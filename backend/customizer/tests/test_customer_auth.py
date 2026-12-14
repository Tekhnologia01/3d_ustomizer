import base64
import io
import json
import zipfile

from django.contrib.auth import get_user_model
from django.test import Client as DjangoClient
from django.test import TestCase
from rest_framework_simplejwt.tokens import RefreshToken

from customizer.models import Client, DesignSubmission, Product, UserProfile


class CustomerAuthTests(TestCase):
    def setUp(self):
        self.store = Client.objects.create(name='Customer Auth Store', slug='customer-auth-store')
        self.product = Product.objects.create(
            name='Custom Mug',
            client=self.store,
            is_active=True,
        )
        self.http = DjangoClient()
        self.email = 'shopper@example.com'
        self.password = 'Better-Than-Common-Password-482!'

    def _post_auth(self, action, product=None, **extra):
        product = product or self.product
        payload = {
            'embed_token': product.embed_token,
            'email': self.email,
            'password': self.password,
            **extra,
        }
        return self.http.post(
            f'/api/embed/products/{product.pk}/customer/{action}/',
            data=json.dumps(payload),
            content_type='application/json',
        )

    def test_customer_can_register_and_sign_in_for_own_storefront(self):
        response = self._post_auth('register', name='Jamie Customer')

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertTrue(payload['access'])
        self.assertTrue(payload['refresh'])
        user = get_user_model().objects.get(email=self.email)
        self.assertTrue(user.check_password(self.password))
        profile = UserProfile.objects.get(user=user)
        self.assertEqual(profile.client, self.store)
        self.assertEqual(profile.role, 'end_user')

        login_response = self._post_auth('login')
        self.assertEqual(login_response.status_code, 200)
        self.assertEqual(login_response.json()['email'], self.email)

    def test_customer_account_cannot_sign_in_for_another_storefront(self):
        self._post_auth('register', name='Jamie Customer')
        other_store = Client.objects.create(name='Another Store', slug='another-store')
        other_product = Product.objects.create(
            name='Another Mug',
            client=other_store,
            is_active=True,
        )

        response = self._post_auth('login', product=other_product)

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()['error'], 'Email or password is incorrect.')

    def test_design_submission_requires_and_records_customer_identity(self):
        self._post_auth('register', name='Jamie Customer')
        user = get_user_model().objects.get(email=self.email)
        access_token = str(RefreshToken.for_user(user).access_token)
        payload = {
            'clientSlug': self.store.slug,
            'productId': self.product.pk,
            'productName': self.product.name,
            'configuration': {'colorName': 'Default'},
        }

        anonymous_response = self.http.post(
            '/api/design-submissions/',
            data=json.dumps(payload),
            content_type='application/json',
        )
        self.assertEqual(anonymous_response.status_code, 401)

        response = self.http.post(
            '/api/design-submissions/',
            data=json.dumps(payload),
            content_type='application/json',
            HTTP_AUTHORIZATION=f'Bearer {access_token}',
        )

        self.assertEqual(response.status_code, 200)
        submission = DesignSubmission.objects.get(pk=response.json()['id'])
        self.assertEqual(submission.user, user)
        self.assertEqual(submission.user_id, user.pk)
        self.assertEqual(submission.client, self.store)

    def test_staff_can_download_all_product_submission_pdfs_as_zip(self):
        admin = get_user_model().objects.create_superuser(
            username='pdf-admin',
            email='pdf-admin@example.com',
            password='Secure-Test-Password-948!',
        )
        access_token = str(RefreshToken.for_user(admin).access_token)
        pdf_bytes = b'%PDF-1.4 test document'
        DesignSubmission.objects.create(
            client=self.store,
            product=self.product,
            product_name=self.product.name,
            pdf_spec_sheet_url=f'data:application/pdf;base64,{base64.b64encode(pdf_bytes).decode()}',
        )

        response = self.http.get(
            f'/api/products/{self.product.pk}/submissions/pdfs/',
            HTTP_AUTHORIZATION=f'Bearer {access_token}',
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response['Content-Type'], 'application/zip')
        with zipfile.ZipFile(io.BytesIO(response.content)) as archive:
            self.assertEqual(len(archive.namelist()), 1)
            self.assertEqual(archive.read(archive.namelist()[0]), pdf_bytes)

    def test_product_pdf_archive_returns_not_found_when_no_pdfs_are_available(self):
        admin = get_user_model().objects.create_superuser(
            username='empty-pdf-admin',
            email='empty-pdf-admin@example.com',
            password='Secure-Test-Password-948!',
        )
        access_token = str(RefreshToken.for_user(admin).access_token)

        response = self.http.get(
            f'/api/products/{self.product.pk}/submissions/pdfs/',
            HTTP_AUTHORIZATION=f'Bearer {access_token}',
        )

        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json()['error'], 'No PDFs are available for this product.')
