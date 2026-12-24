import json
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import Mock, patch

from django.core.files.base import ContentFile
from django.test import Client as DjangoClient, TestCase as DjangoTestCase, override_settings

from customizer.models import Client, Product, ProductColor
from customizer.views import _optional_color_value, download_external_color_images, save_product_colors


class DownloadExternalColorImagesTests(TestCase):
    def test_downloads_only_remote_images_without_uploaded_files(self):
        color = SimpleNamespace(
            image=None,
            image_url='https://images.example.com/front.jpg',
            back_image='already-uploaded.jpg',
            back_image_url='https://images.example.com/back.jpg',
            left_image=None,
            left_image_url='/media/products/colors/left.jpg',
            right_image=None,
            right_image_url='',
            top_image=None,
            top_image_url=None,
        )
        product = SimpleNamespace(color_variants=Mock())
        product.color_variants.all.return_value = [color]

        with patch('customizer.views.download_external_image') as download:
            download_external_color_images(product)

        download.assert_called_once_with(
            color,
            'https://images.example.com/front.jpg',
            'image',
        )

    def test_literal_none_color_urls_are_treated_as_missing(self):
        color = ProductColor(image_url='None', back_image_url='null')

        self.assertIsNone(color.image_url_for('front'))
        self.assertIsNone(color.image_url_for('back'))
        self.assertIsNone(_optional_color_value('None'))
        self.assertIsNone(_optional_color_value('undefined'))


class ProductZoneColorImageTests(DjangoTestCase):
    def setUp(self):
        self.media_dir = TemporaryDirectory()
        self.addCleanup(self.media_dir.cleanup)
        settings_override = override_settings(MEDIA_ROOT=self.media_dir.name)
        settings_override.enable()
        self.addCleanup(settings_override.disable)

        self.store = Client.objects.create(name='Color Image Store', slug='color-image-store')
        self.product = Product.objects.create(name='Color Image Product', client=self.store)
        ProductColor.objects.create(
            product=self.product,
            name='Red',
            image_url='https://images.example.com/red-front.jpg',
        )
        self.http = DjangoClient()

    def test_uploaded_color_image_is_saved_under_configured_media_root(self):
        save_product_colors(
            self.product,
            json.dumps([{'name': 'Tan'}]),
            {'color_0_image': ContentFile(b'test image', name='tan-front.png')},
        )

        color = self.product.color_variants.get(name='Tan')
        self.assertEqual(color.image_url_for('front'), '/media/products/colors/tan-front.png')
        self.assertTrue((Path(self.media_dir.name) / color.image.name).is_file())

    def test_saving_color_variants_preserves_existing_ids_and_generated_models(self):
        color = self.product.color_variants.get(name='Red')
        color.model_3d.save('red-model.glb', ContentFile(b'glb model'), save=True)
        model_name = color.model_3d.name

        save_product_colors(
            self.product,
            json.dumps([{
                'id': color.id,
                'name': color.name,
                'hex_code': '#FF0000',
                'image_url': color.image_url,
            }]),
        )

        saved_color = self.product.color_variants.get(name='Red')
        self.assertEqual(saved_color.id, color.id)
        self.assertEqual(saved_color.model_3d.name, model_name)
        self.assertEqual(saved_color.hex_code, '#FF0000')

    @patch('customizer.views.download_external_product_images')
    @patch('customizer.views.download_external_color_images')
    def test_product_zones_localize_external_variant_images_before_returning_them(
        self,
        download_colors,
        download_product_images,
    ):
        def save_color_image(product):
            color = product.color_variants.get(name='Red')
            color.image.save('red-front.jpg', ContentFile(b'test image'), save=True)

        download_colors.side_effect = save_color_image

        response = self.http.get(f'/api/zones/{self.product.pk}/')

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json()['color_variants'][0]['image_url'],
            '/media/products/colors/red-front.jpg',
        )
        download_product_images.assert_called_once()
        download_colors.assert_called_once()
