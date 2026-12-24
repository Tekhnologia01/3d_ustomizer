from io import BytesIO
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client as DjangoClient
from django.test import TestCase, override_settings
from PIL import Image
from rest_framework_simplejwt.tokens import RefreshToken

from customizer.models import Client, CustomerProductVideo, Product, ProductColor, UserProfile


def image_bytes(image_format, color, mode='RGB'):
    output = BytesIO()
    Image.new(mode, (32, 32), color).save(output, format=image_format)
    return output.getvalue()


class CustomerVideoTests(TestCase):
    def setUp(self):
        self.store = Client.objects.create(name='Video Store', slug='video-store')
        self.product = Product.objects.create(name='Structured Cap', client=self.store, is_active=True)
        self.customer = get_user_model().objects.create_user(
            username='cap-customer@example.com',
            email='cap-customer@example.com',
            password='Customer-Test-Password-491!',
        )
        UserProfile.objects.create(user=self.customer, client=self.store, role='end_user')
        self.other_customer = get_user_model().objects.create_user(
            username='other-customer@example.com',
            email='other-customer@example.com',
            password='Customer-Test-Password-492!',
        )
        UserProfile.objects.create(user=self.other_customer, client=self.store, role='end_user')
        self.access_token = str(RefreshToken.for_user(self.customer).access_token)
        self.http = DjangoClient()

    @override_settings(GEMINI_API_KEY='test-key')
    @patch('customizer.views_video.GeminiVideoService.create_video', return_value='interaction-test')
    @patch('customizer.views_video._get_product_reference_images')
    def test_video_generation_uses_all_available_branded_views_and_tracks_customer(
        self,
        get_references,
        create_video,
    ):
        sides = ('front', 'back', 'left', 'right', 'top')
        get_references.return_value = [
            (side, image_bytes('JPEG', (220, 220, 220)), 'image/jpeg')
            for side in sides
        ]
        form_data = {
            'embed_token': self.product.embed_token,
            'color_name': 'Default',
        }
        for side in sides:
            form_data[f'view_{side}'] = SimpleUploadedFile(
                f'{side}-design.png',
                image_bytes('PNG', (30, 80, 190, 255), mode='RGBA'),
                content_type='image/png',
            )

        response = self.http.post(
            f'/api/embed/products/{self.product.pk}/customer/videos/',
            data=form_data,
            HTTP_AUTHORIZATION=f'Bearer {self.access_token}',
        )

        self.assertEqual(response.status_code, 202)
        job = CustomerProductVideo.objects.get(pk=response.json()['id'])
        self.assertEqual(job.customer, self.customer)
        self.assertEqual(job.product, self.product)
        self.assertEqual(job.client, self.store)
        self.assertEqual(job.status, 'generating')

        sent_references = create_video.call_args.args[0]
        self.assertEqual([reference[0] for reference in sent_references], list(sides))
        self.assertTrue(all(reference[2] == 'image/jpeg' for reference in sent_references))

        duplicate_response = self.http.post(
            f'/api/embed/products/{self.product.pk}/customer/videos/',
            data={
                'embed_token': self.product.embed_token,
                'color_name': 'Default',
            },
            HTTP_AUTHORIZATION=f'Bearer {self.access_token}',
        )
        self.assertEqual(duplicate_response.status_code, 409)
        self.assertEqual(duplicate_response.json()['id'], job.pk)
        create_video.assert_called_once()

    @override_settings(GEMINI_API_KEY='test-key')
    @patch('customizer.views_video.GeminiVideoService.create_video', return_value='interaction-retry')
    @patch('customizer.views_video._get_product_reference_images')
    def test_failed_video_can_be_retried_without_creating_another_job(
        self,
        get_references,
        create_video,
    ):
        get_references.return_value = [
            ('front', image_bytes('JPEG', (220, 220, 220)), 'image/jpeg'),
        ]
        failed_job = CustomerProductVideo.objects.create(
            client=self.store,
            product=self.product,
            customer=self.customer,
            color_name='Default',
            status='failed',
            error='Temporary provider failure.',
        )

        response = self.http.post(
            f'/api/embed/products/{self.product.pk}/customer/videos/',
            data={
                'embed_token': self.product.embed_token,
                'color_name': 'Default',
            },
            HTTP_AUTHORIZATION=f'Bearer {self.access_token}',
        )

        self.assertEqual(response.status_code, 202)
        self.assertEqual(response.json()['id'], failed_job.pk)
        failed_job.refresh_from_db()
        self.assertEqual(failed_job.status, 'generating')
        self.assertIsNone(failed_job.error)
        self.assertEqual(
            CustomerProductVideo.objects.filter(customer=self.customer, product=self.product).count(),
            1,
        )
        create_video.assert_called_once()

    @override_settings(GEMINI_API_KEY='test-key')
    @patch('customizer.views_video.GeminiVideoService.create_video', return_value='interaction-color')
    @patch('customizer.views_video._get_product_reference_images')
    def test_customer_can_generate_one_video_for_each_color(
        self,
        get_references,
        create_video,
    ):
        ProductColor.objects.create(product=self.product, name='Blue')
        get_references.return_value = [
            ('front', image_bytes('JPEG', (30, 80, 190)), 'image/jpeg'),
        ]

        response_ids = []
        for color_name in ('Default', 'Blue'):
            response = self.http.post(
                f'/api/embed/products/{self.product.pk}/customer/videos/',
                data={
                    'embed_token': self.product.embed_token,
                    'color_name': color_name,
                },
                HTTP_AUTHORIZATION=f'Bearer {self.access_token}',
            )
            self.assertEqual(response.status_code, 202)
            response_ids.append(response.json()['id'])

        self.assertEqual(
            set(CustomerProductVideo.objects.filter(
                customer=self.customer,
                product=self.product,
            ).values_list('color_name', flat=True)),
            {'Default', 'Blue'},
        )
        self.assertEqual(len(set(response_ids)), 2)
        self.assertEqual(create_video.call_count, 2)

    @override_settings(GEMINI_API_KEY='test-key')
    @patch('customizer.views_video.GeminiVideoService.create_video', return_value='interaction-base-color')
    @patch('customizer.views_video._get_product_reference_images')
    def test_base_product_color_name_is_valid_for_personalized_video(
        self,
        get_references,
        create_video,
    ):
        self.product.color_name = 'Red'
        self.product.color_hex = '#CC0000'
        self.product.save(update_fields=['color_name', 'color_hex'])
        get_references.return_value = [
            ('front', image_bytes('JPEG', (220, 20, 20)), 'image/jpeg'),
        ]

        response = self.http.post(
            f'/api/embed/products/{self.product.pk}/customer/videos/',
            data={
                'embed_token': self.product.embed_token,
                'color_name': 'Red',
            },
            HTTP_AUTHORIZATION=f'Bearer {self.access_token}',
        )

        self.assertEqual(response.status_code, 202)
        job = CustomerProductVideo.objects.get(pk=response.json()['id'])
        self.assertEqual(job.color_name, 'Red')
        create_video.assert_called_once()

    def test_customer_video_list_and_status_are_private_to_owner(self):
        job = CustomerProductVideo.objects.create(
            client=self.store,
            product=self.product,
            customer=self.customer,
            status='failed',
            error='Provider failed.',
        )
        other_job = CustomerProductVideo.objects.create(
            client=self.store,
            product=self.product,
            customer=self.other_customer,
            status='failed',
        )
        url = f'/api/embed/products/{self.product.pk}/customer/videos/list/?embed_token={self.product.embed_token}'

        response = self.http.get(url, HTTP_AUTHORIZATION=f'Bearer {self.access_token}')

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['count'], 1)
        self.assertEqual(response.json()['videos'][0]['id'], job.pk)
        self.assertNotEqual(job.pk, other_job.pk)

        foreign_job_response = self.http.get(
            f'/api/embed/products/{self.product.pk}/customer/videos/{other_job.pk}/?embed_token={self.product.embed_token}',
            HTTP_AUTHORIZATION=f'Bearer {self.access_token}',
        )
        self.assertEqual(foreign_job_response.status_code, 404)

