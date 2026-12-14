import base64
import logging

import requests
from django.conf import settings

logger = logging.getLogger(__name__)


class GeminiVideoError(Exception):
    pass


class GeminiVideoService:
    API_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions'
    MODEL = 'gemini-omni-1.2-flash'
    MAX_VIDEO_BYTES = 50 * 1024 * 1024

    @classmethod
    def _headers(cls):
        api_key = getattr(settings, 'GEMINI_API_KEY', '')
        if not api_key:
            raise GeminiVideoError('Gemini API key is not configured on the backend.')
        return {
            'Content-Type': 'application/json',
            'x-goog-api-key': api_key,
        }

    @classmethod
    def create_video(cls, images):
        if not images:
            raise GeminiVideoError('At least one product image is required.')

        inputs = []
        for index, (view, image_bytes, mime_type) in enumerate(images, start=1):
            inputs.extend([
                {
                    'type': 'text',
                    'text': f'Reference image {index}: {view} view of the product.',
                },
                {
                    'type': 'image',
                    'data': base64.b64encode(image_bytes).decode('ascii'),
                    'mime_type': mime_type,
                },
            ])
        inputs.append({
            'type': 'text',
            'text': (
                f'Create a smooth product turntable video using all {len(images)} provided '
                'reference view(s) of the same exact product. Each reference is labeled with its '
                'view direction; use every view as authoritative evidence and do not disregard '
                'rear, side, or top views. Rotate the product in place around its vertical axis '
                'through one complete 360-degree turn, ending in its starting pose. Keep the '
                'camera fixed at eye level; only the product rotates as one rigid object. '
                'Preserve the exact construction and silhouette visible in the references: do '
                'not invent, remove, duplicate, or alter any structural feature, opening, mesh, '
                'vent, hole, seam, stitch, strap, handle, button, panel, texture, or attachment. '
                'Do not fill in, cover, or replace mesh or perforations. Preserve the exact '
                'colors, materials, proportions, and branding. Any printed logo or artwork shown '
                'on a reference must remain attached to the same product surface and in the same '
                'position and orientation as the product turns; do not redraw, reinterpret, '
                'duplicate, or move it. Center the product against a clean neutral studio '
                'background with steady soft lighting. Do not add a platform, props, captions, '
                'or text. Make the video completely silent, with no audio track, music, speech, '
                'or ambient sound.'
            ),
        })

        payload = {
            'model': cls.MODEL,
            'input': inputs,
            'background': True,
            'generation_config': {
                'video_config': {
                    'task': 'image_to_video' if len(images) == 1 else 'reference_to_video',
                },
            },
            'response_format': {
                'type': 'video',
                'duration': '5s',
                'resolution': '360p',
                'aspect_ratio': '16:9',
            },
        }

        try:
            response = requests.post(
                cls.API_URL,
                headers=cls._headers(),
                json=payload,
                timeout=60,
            )
            response.raise_for_status()
            result = response.json()
        except requests.RequestException as exc:
            logger.exception('Gemini video generation request failed.')
            raise GeminiVideoError('Could not start Gemini video generation.') from exc
        except ValueError as exc:
            logger.exception('Gemini returned invalid JSON when starting video generation.')
            raise GeminiVideoError('Gemini returned an invalid response.') from exc

        interaction_id = result.get('id')
        if not interaction_id:
            logger.error('Gemini response did not contain an interaction ID: %s', result)
            raise GeminiVideoError('Gemini did not return a video generation ID.')
        return interaction_id

    @classmethod
    def get_interaction(cls, interaction_id):
        try:
            response = requests.get(
                f'{cls.API_URL}/{interaction_id}',
                headers=cls._headers(),
                timeout=60,
            )
            response.raise_for_status()
            return response.json()
        except requests.RequestException as exc:
            logger.exception('Gemini video status request failed for interaction %s.', interaction_id)
            raise GeminiVideoError('Could not check Gemini video generation status.') from exc
        except ValueError as exc:
            logger.exception('Gemini returned invalid JSON for interaction %s.', interaction_id)
            raise GeminiVideoError('Gemini returned an invalid status response.') from exc

    @classmethod
    def extract_video(cls, interaction):
        for step in interaction.get('steps', []):
            if step.get('type') != 'model_output':
                continue
            for item in step.get('content', []):
                if item.get('type') != 'video' or not item.get('data'):
                    continue
                try:
                    video_bytes = base64.b64decode(item['data'], validate=True)
                except (ValueError, TypeError) as exc:
                    raise GeminiVideoError('Gemini returned invalid video data.') from exc
                if not video_bytes or len(video_bytes) > cls.MAX_VIDEO_BYTES:
                    raise GeminiVideoError('Gemini video output is empty or exceeds the 50 MB limit.')
                return video_bytes
        raise GeminiVideoError('Gemini completed the task without returning an MP4 video.')
