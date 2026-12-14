from io import BytesIO
from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import Mock, patch

from customizer.services.gemini_video import GeminiVideoService
from customizer.views_video import _get_product_reference_images


class ProductReferenceImageTests(TestCase):
    def test_uses_available_unique_images_and_keeps_view_labels(self):
        class ImageField:
            def __init__(self, data):
                self.data = data

            def open(self, mode):
                return BytesIO(self.data)

        product = SimpleNamespace(
            image=ImageField(b'front'),
            right_image=ImageField(b'front'),
            back_image=ImageField(b'back'),
            left_image=None,
            top_image=None,
            image_url='',
            right_image_url='',
            back_image_url='',
            left_image_url='',
            top_image_url='',
        )

        with patch(
            'customizer.views_video._compress_reference_image',
            side_effect=lambda data: (data, 'image/jpeg'),
        ):
            images = _get_product_reference_images(product)

        self.assertEqual(
            images,
            [
                ('front', b'front', 'image/jpeg'),
                ('back', b'back', 'image/jpeg'),
            ],
        )


class GeminiVideoPayloadTests(TestCase):
    @patch.object(GeminiVideoService, '_headers', return_value={})
    @patch('customizer.services.gemini_video.requests.post')
    def test_payload_uses_any_available_reference_count(self, mock_post, _mock_headers):
        response = Mock()
        response.json.return_value = {'id': 'interaction-id'}
        mock_post.return_value = response

        for image_count in range(1, 5):
            with self.subTest(image_count=image_count):
                images = [
                    (f'view-{index}', b'image-data', 'image/jpeg')
                    for index in range(1, image_count + 1)
                ]

                GeminiVideoService.create_video(images)

                payload = mock_post.call_args.kwargs['json']
                self.assertEqual(
                    payload['generation_config']['video_config']['task'],
                    'image_to_video' if image_count == 1 else 'reference_to_video',
                )
                reference_labels = [
                    item['text']
                    for item in payload['input']
                    if item['type'] == 'text' and item['text'].startswith('Reference image')
                ]
                self.assertEqual(len(reference_labels), image_count)
                self.assertIn(f'all {image_count} provided reference view(s)', payload['input'][-1]['text'])
                self.assertIn('the camera fixed', payload['input'][-1]['text'])
