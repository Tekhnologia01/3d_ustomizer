import json

from django.test import Client as DjangoClient
from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework_simplejwt.tokens import RefreshToken

from customizer.models import Client, Product


class ClientViewAccessTests(TestCase):
    def setUp(self):
        self.store = Client.objects.create(
            name='Restricted Store',
            slug='restricted-store',
            allow_3d_view=False,
            allow_video_view=False,
        )
        self.product = Product.objects.create(
            name='Restricted Product',
            client=self.store,
            is_active=True,
            tripo_model_url='https://cdn.example.com/product.glb',
            gemini_video_status='completed',
            gemini_video_error='Internal generation detail',
        )
        self.http = DjangoClient()

    def test_disabled_views_are_removed_from_product_api(self):
        response = self.http.get(f'/api/products/?client={self.store.slug}')

        self.assertEqual(response.status_code, 200)
        product = response.json()[0]
        self.assertFalse(product['allow_3d_view'])
        self.assertFalse(product['allow_video_view'])
        self.assertIsNone(product['model_3d_url'])
        self.assertIsNone(product['tripo_model_url'])
        self.assertEqual(product['model_history'], [])
        self.assertIsNone(product['gemini_video_status'])
        self.assertIsNone(product['gemini_video_error'])

    def test_disabled_video_view_blocks_embedded_video_generation(self):
        response = self.http.post(
            f'/api/embed/products/{self.product.pk}/generate-video/',
            data=json.dumps({'embed_token': self.product.embed_token}),
            content_type='application/json',
        )

        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json()['error'], 'Video view is disabled for this storefront.')

    def test_disabled_video_view_blocks_customer_video_generation(self):
        response = self.http.post(
            f'/api/embed/products/{self.product.pk}/customer/videos/',
            {'embed_token': self.product.embed_token},
        )

        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json()['error'], 'Video view is disabled for this storefront.')

    def test_view_access_defaults_to_enabled_for_existing_clients(self):
        default_store = Client.objects.create(name='Default Store', slug='default-store')
        Product.objects.create(name='Default Product', client=default_store, is_active=True)

        response = self.http.get(f'/api/products/?client={default_store.slug}')

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()[0]['allow_3d_view'])
        self.assertTrue(response.json()[0]['allow_video_view'])

    def test_staff_can_toggle_client_view_access_through_client_manager_api(self):
        admin = get_user_model().objects.create_user(
            username='global-admin',
            password='Test-Admin-Password-491!',
            is_staff=True,
        )
        access_token = str(RefreshToken.for_user(admin).access_token)

        response = self.http.post(
            f'/api/clients/{self.store.pk}/update/',
            {'allow_3d_view': 'false', 'allow_video_view': 'true'},
            HTTP_AUTHORIZATION=f'Bearer {access_token}',
        )

        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.json()['allow_3d_view'])
        self.assertTrue(response.json()['allow_video_view'])
        self.store.refresh_from_db()
        self.assertFalse(self.store.allow_3d_view)
        self.assertTrue(self.store.allow_video_view)
