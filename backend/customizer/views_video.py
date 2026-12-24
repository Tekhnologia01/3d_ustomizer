import hashlib
import hmac
import ipaddress
import json
import logging
import os
import socket
from io import BytesIO
from pathlib import Path
from urllib.parse import unquote, urlsplit

import requests
from django.conf import settings
from django.core.files.base import ContentFile
from django.db import IntegrityError, transaction
from django.http import JsonResponse
from django.shortcuts import get_object_or_404
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_POST
from PIL import Image, ImageOps, UnidentifiedImageError
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.authentication import JWTAuthentication

from .models import CustomerProductVideo, Product
from .services.gemini_video import GeminiVideoError, GeminiVideoService

logger = logging.getLogger(__name__)
MAX_REFERENCE_IMAGE_BYTES = 15 * 1024 * 1024
MAX_DESIGN_OVERLAY_BYTES = 5 * 1024 * 1024
MAX_VIDEO_REQUEST_BYTES = 30 * 1024 * 1024
REFERENCE_SIDES = ('front', 'right', 'back', 'left', 'top')
SUPPORTED_IMAGE_TYPES = {'image/jpeg', 'image/png', 'image/webp'}


def _get_active_color_variant(product, color_variant_id=None, color_name=''):
    if color_variant_id:
        try:
            return product.color_variants.filter(pk=int(color_variant_id), is_active=True).first()
        except (TypeError, ValueError):
            return None
    return product.color_variants.filter(name=color_name, is_active=True).first() if color_name else None


def _read_bounded(stream):
    data = stream.read(MAX_REFERENCE_IMAGE_BYTES + 1)
    if len(data) > MAX_REFERENCE_IMAGE_BYTES:
        raise GeminiVideoError('A product reference image exceeds the 15 MB limit.')
    return data


def _local_media_path(url):
    parsed = urlsplit(url)
    if not parsed.path.startswith(settings.MEDIA_URL):
        return None

    media_root = Path(settings.MEDIA_ROOT).resolve()
    candidate = (media_root / unquote(parsed.path[len(settings.MEDIA_URL):])).resolve()
    try:
        if os.path.commonpath((str(media_root), str(candidate))) != str(media_root):
            raise GeminiVideoError('Invalid local media image path.')
    except ValueError as exc:
        raise GeminiVideoError('Invalid local media image path.') from exc
    return candidate


def _fetch_remote_image(url):
    parsed = urlsplit(url)
    if parsed.scheme != 'https' or not parsed.hostname or parsed.username or parsed.password:
        raise GeminiVideoError('Only public HTTPS product image URLs can be used.')

    try:
        addresses = {
            ipaddress.ip_address(info[4][0])
            for info in socket.getaddrinfo(parsed.hostname, 443, type=socket.SOCK_STREAM)
        }
    except (OSError, ValueError) as exc:
        raise GeminiVideoError('Could not resolve a product image URL.') from exc
    if not addresses or any(not address.is_global for address in addresses):
        raise GeminiVideoError('Product image URLs must resolve to a public internet address.')

    try:
        response = requests.get(url, timeout=15, stream=True, allow_redirects=False)
        response.raise_for_status()
        content_type = response.headers.get('Content-Type', '').split(';', 1)[0].strip().lower()
        if content_type not in SUPPORTED_IMAGE_TYPES:
            raise GeminiVideoError('Product image URLs must return a JPEG, PNG, or WebP image.')
        data = _read_bounded(response.raw)
    except requests.RequestException as exc:
        raise GeminiVideoError('Could not download a product reference image.') from exc

    return data, content_type


def _compress_reference_image(data):
    try:
        with Image.open(BytesIO(data)) as source:
            image = ImageOps.exif_transpose(source)
            if image.mode not in ('RGB', 'L'):
                image = image.convert('RGBA')
                background = Image.new('RGBA', image.size, (255, 255, 255, 255))
                image = Image.alpha_composite(background, image).convert('RGB')
            elif image.mode == 'L':
                image = image.convert('RGB')
            image.thumbnail((1536, 1536), Image.Resampling.LANCZOS)
            output = BytesIO()
            image.save(output, format='JPEG', quality=88, optimize=True)
            return output.getvalue(), 'image/jpeg'
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise GeminiVideoError('A product reference file is not a valid supported image.') from exc


def _get_product_reference_images(product, color_name=None, deduplicate=True):
    images = []
    seen_images = set()
    color_variant = None
    if color_name:
        color_variant = product.color_variants.filter(name=color_name, is_active=True).first()

    for side in REFERENCE_SIDES:
        field_name = 'image' if side == 'front' else f'{side}_image'
        url_name = 'image_url' if side == 'front' else f'{side}_image_url'
        image_field = getattr(color_variant, field_name) if color_variant else None
        image_url = color_variant.image_url_for(side) if color_variant else None
        if not image_field and not image_url:
            image_field = getattr(product, field_name)
            image_url = getattr(product, url_name)

        if image_field:
            try:
                with image_field.open('rb') as image_file:
                    raw = _read_bounded(image_file)
            except OSError as exc:
                raise GeminiVideoError(f'Could not read the product {side} image.') from exc
        else:
            image_url = (image_url or '').strip()
            if not image_url:
                continue
            local_path = _local_media_path(image_url)
            if local_path:
                try:
                    with local_path.open('rb') as image_file:
                        raw = _read_bounded(image_file)
                except OSError as exc:
                    raise GeminiVideoError(f'Could not read the product {side} image.') from exc
            else:
                raw, _ = _fetch_remote_image(image_url)

        image_bytes, mime_type = _compress_reference_image(raw)
        image_digest = hashlib.sha256(image_bytes).digest()
        if deduplicate and image_digest in seen_images:
            continue
        seen_images.add(image_digest)
        images.append((side, image_bytes, mime_type))

    return images


def _get_customer_design_overlays(request):
    overlays = {}
    content_length = request.META.get('CONTENT_LENGTH')
    if content_length:
        try:
            request_size = int(content_length)
        except (TypeError, ValueError) as exc:
            raise GeminiVideoError('The design image request has an invalid content length.') from exc
        if request_size > MAX_VIDEO_REQUEST_BYTES:
            raise GeminiVideoError('The design images exceed the total upload limit.')

    for side in REFERENCE_SIDES:
        upload = request.FILES.get(f'view_{side}')
        if not upload:
            continue
        if upload.size > MAX_DESIGN_OVERLAY_BYTES:
            raise GeminiVideoError(f'The {side} design image exceeds the 5 MB limit.')
        try:
            with Image.open(upload) as source:
                overlay = ImageOps.exif_transpose(source).convert('RGBA')
                if overlay.width > 4096 or overlay.height > 4096:
                    raise GeminiVideoError(f'The {side} design image dimensions exceed the limit.')
                overlay.thumbnail((1536, 1536), Image.Resampling.LANCZOS)
                overlays[side] = overlay.copy()
        except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
            raise GeminiVideoError(f'The {side} design image is invalid.') from exc
    return overlays


def _compose_customer_video_references(product, color_name, overlays):
    references = _get_product_reference_images(product, color_name, deduplicate=False)
    if not references:
        raise GeminiVideoError('This product has no reference images available for video generation.')

    composed = []
    for side, image_bytes, mime_type in references:
        overlay = overlays.get(side)
        if overlay is None:
            composed.append((side, image_bytes, mime_type))
            continue

        with Image.open(BytesIO(image_bytes)) as source:
            base = ImageOps.exif_transpose(source).convert('RGB')
            base.thumbnail((1536, 1536), Image.Resampling.LANCZOS)
            product_canvas = Image.new('RGBA', (1536, 1536), (255, 255, 255, 255))
            product_canvas.alpha_composite(
                base.convert('RGBA'),
                ((1536 - base.width) // 2, (1536 - base.height) // 2),
            )
        if overlay.size != (1536, 1536):
            overlay = overlay.resize((1536, 1536), Image.Resampling.LANCZOS)
        product_canvas.alpha_composite(overlay)
        output = BytesIO()
        product_canvas.convert('RGB').save(output, format='JPEG', quality=92, optimize=True)
        composed.append((side, output.getvalue(), 'image/jpeg'))

    return composed


def _get_customer_video_user(request, product):
    try:
        auth_tuple = JWTAuthentication().authenticate(request)
    except AuthenticationFailed:
        return None, JsonResponse({'error': 'Please sign in again to continue.'}, status=401)

    if not auth_tuple:
        return None, JsonResponse({'error': 'Please sign in to generate a personalized video.'}, status=401)

    user, _ = auth_tuple
    profile = getattr(user, 'profile', None)
    if (
        user.is_staff
        or not profile
        or profile.role != 'end_user'
        or profile.client_id != product.client_id
    ):
        return None, JsonResponse({'error': 'This customer account cannot generate videos for this storefront.'}, status=403)
    return user, None


def _validate_customer_video_embed_token(request, product):
    token = request.POST.get('embed_token', '') if request.method == 'POST' else request.GET.get('embed_token', '')
    return bool(
        isinstance(token, str)
        and product.embed_token
        and hmac.compare_digest(token, product.embed_token)
    )


def _check_product_access(request, product):
    profile = getattr(request.user, 'profile', None)
    if profile and profile.client_id and product.client_id != profile.client_id:
        return JsonResponse({'error': 'You do not have permission to generate a video for this product.'}, status=403)
    return None


def _interaction_failure_message(interaction, provider_status):
    errors = interaction.get('errors') or []
    if isinstance(errors, dict):
        errors = [errors]

    messages = [
        ' '.join(error['message'].split())
        for error in errors
        if isinstance(error, dict)
        and isinstance(error.get('message'), str)
        and error['message'].strip()
    ]
    if messages:
        return 'Gemini error: ' + ' '.join(messages)[:900]
    if provider_status == 'incomplete':
        return 'Gemini returned an incomplete video generation.'
    if provider_status == 'cancelled':
        return 'Gemini video generation was cancelled.'
    return 'Gemini did not complete the video generation.'


def _validate_embed_token(request, product):
    if request.method == 'GET':
        token = request.GET.get('embed_token', '')
    else:
        try:
            data = json.loads(request.body)
        except (json.JSONDecodeError, UnicodeDecodeError):
            data = {}
        token = data.get('embed_token', '') if isinstance(data, dict) else ''

    return bool(
        isinstance(token, str)
        and product.embed_token
        and hmac.compare_digest(token, product.embed_token)
    )


@csrf_exempt
@require_POST
def generate_product_video(request, pk):
    product = get_object_or_404(Product, pk=pk, is_active=True)
    access_error = _check_product_access(request, product)
    if access_error:
        return access_error
    if not settings.GEMINI_API_KEY:
        return JsonResponse({'error': 'Gemini video generation is not configured on the backend.'}, status=503)

    color_name = (request.POST.get('color_name') or '').strip()
    color_variant_id = request.POST.get('color_variant_id')
    color_variant = None
    if color_variant_id or color_name:
        color_variant = _get_active_color_variant(product, color_variant_id, color_name)
        if not color_variant:
            return JsonResponse({'error': 'The selected product color is unavailable.'}, status=400)
        color_name = color_variant.name
    video_target = color_variant or product
    if video_target.gemini_video_status == 'generating':
        return JsonResponse({'error': 'A video is already being generated for this product.'}, status=409)

    try:
        images = _get_product_reference_images(product, color_name=color_name or None)
        if not images:
            return JsonResponse({'error': 'Upload at least one product image for this color before generating a video.'}, status=400)
        interaction_id = GeminiVideoService.create_video(images)
    except GeminiVideoError as exc:
        logger.warning(
            'Could not start product video generation for product %s, color %s: %s',
            pk,
            color_name or 'Default',
            exc,
        )
        return JsonResponse({'error': str(exc)}, status=502)

    video_target.gemini_video_interaction_id = interaction_id
    video_target.gemini_video_status = 'generating'
    video_target.gemini_video_error = None
    video_target.save(update_fields=[
        'gemini_video_interaction_id',
        'gemini_video_status',
        'gemini_video_error',
    ])
    return JsonResponse({'status': 'generating', 'color_name': color_name or None}, status=202)


@csrf_exempt
@require_POST
def generate_embedded_product_video(request, pk):
    product = get_object_or_404(Product, pk=pk, is_active=True)
    if not _validate_embed_token(request, product):
        return JsonResponse({'error': 'Invalid product embed token.'}, status=403)
    if product.client_id and not product.client.allow_video_view:
        return JsonResponse({'error': 'Video view is disabled for this storefront.'}, status=403)
    if product.gemini_video_public_generation_used or product.gemini_video or product.gemini_video_status == 'generating':
        return JsonResponse({
            'error': 'Public video generation has already been used for this product.',
            'status': product.gemini_video_status or 'not_generated',
            'video_url': product.gemini_video.url if product.gemini_video else None,
            'public_generation_used': product.gemini_video_public_generation_used,
        }, status=409)
    if not settings.GEMINI_API_KEY:
        return JsonResponse({'error': 'Video generation is not configured.'}, status=503)

    try:
        images = _get_product_reference_images(product)
        if not images:
            return JsonResponse({'error': 'This product has no images available for video generation.'}, status=400)
    except GeminiVideoError as exc:
        logger.warning('Could not load public video references for product %s: %s', pk, exc)
        return JsonResponse({'error': str(exc)}, status=400)

    with transaction.atomic():
        product = get_object_or_404(Product.objects.select_for_update(), pk=pk, is_active=True)
        if product.gemini_video_public_generation_used or product.gemini_video or product.gemini_video_status == 'generating':
            return JsonResponse({
                'error': 'Public video generation has already been used for this product.',
                'status': product.gemini_video_status or 'not_generated',
                'public_generation_used': product.gemini_video_public_generation_used,
            }, status=409)

        product.gemini_video_public_generation_used = True
        product.gemini_video_status = 'generating'
        product.gemini_video_error = None
        product.save(update_fields=[
            'gemini_video_public_generation_used',
            'gemini_video_status',
            'gemini_video_error',
        ])

    try:
        interaction_id = GeminiVideoService.create_video(images)
    except GeminiVideoError as exc:
        logger.warning('Could not start public video generation for product %s: %s', pk, exc)
        Product.objects.filter(pk=pk).update(
            gemini_video_status='failed',
            gemini_video_error=str(exc),
        )
        return JsonResponse({
            'status': 'failed',
            'public_generation_used': True,
            'error': 'Video generation could not be started. Please contact the store.',
        }, status=502)

    product.gemini_video_interaction_id = interaction_id
    product.save(update_fields=['gemini_video_interaction_id'])
    return JsonResponse({
        'status': 'generating',
        'public_generation_used': True,
    }, status=202)


def _get_video_status_response(product, expose_details=True, color_variant=None):
    video_target = color_variant or product
    has_pending_diagnostics = (
        video_target.gemini_video_status == 'failed'
        and bool(video_target.gemini_video_interaction_id)
    )
    if (
        not video_target.gemini_video_interaction_id
        or (video_target.gemini_video_status != 'generating' and not has_pending_diagnostics)
    ):
        return JsonResponse({
            'status': video_target.gemini_video_status or 'not_generated',
            'video_url': video_target.gemini_video.url if video_target.gemini_video else None,
            'error': video_target.gemini_video_error if expose_details else (
                'Video generation did not complete. Please contact the store.'
                if video_target.gemini_video_status == 'failed' else None
            ),
            'public_generation_used': product.gemini_video_public_generation_used,
        })

    try:
        interaction = GeminiVideoService.get_interaction(video_target.gemini_video_interaction_id)
        provider_status = str(interaction.get('status') or '').lower()
        if provider_status not in ('completed', 'failed', 'cancelled', 'incomplete'):
            return JsonResponse({
                'status': 'generating',
                'video_url': video_target.gemini_video.url if video_target.gemini_video else None,
                'public_generation_used': product.gemini_video_public_generation_used,
            })

        if provider_status != 'completed':
            video_target.gemini_video_status = 'failed'
            video_target.gemini_video_error = _interaction_failure_message(interaction, provider_status)
            video_target.gemini_video_interaction_id = None
            logger.warning(
                'Gemini interaction for product %s, color %s ended with status %s: %s',
                product.pk,
                color_variant.name if color_variant else 'Default',
                provider_status,
                video_target.gemini_video_error,
            )
            video_target.save(update_fields=[
                'gemini_video_status',
                'gemini_video_error',
                'gemini_video_interaction_id',
            ])
            return JsonResponse({
                'status': 'failed',
                'video_url': video_target.gemini_video.url if video_target.gemini_video else None,
                'error': video_target.gemini_video_error if expose_details else (
                    'Video generation did not complete. Please contact the store.'
                ),
                'public_generation_used': product.gemini_video_public_generation_used,
            })

        video_bytes = GeminiVideoService.extract_video(interaction)
        previous_name = video_target.gemini_video.name if video_target.gemini_video else None
        video_target.gemini_video.save(
            f'product-{product.pk}-color-{color_variant.pk}-gemini.mp4' if color_variant else f'product-{product.pk}-gemini.mp4',
            ContentFile(video_bytes),
            save=False,
        )
        new_name = video_target.gemini_video.name
        video_target.gemini_video_status = 'completed'
        video_target.gemini_video_interaction_id = None
        video_target.gemini_video_error = None
        video_target.save(update_fields=[
            'gemini_video',
            'gemini_video_status',
            'gemini_video_interaction_id',
            'gemini_video_error',
        ])
        if previous_name and previous_name != new_name:
            video_target.gemini_video.storage.delete(previous_name)

        return JsonResponse({
            'status': 'completed',
            'video_url': video_target.gemini_video.url,
            'public_generation_used': product.gemini_video_public_generation_used,
        })
    except GeminiVideoError as exc:
        logger.warning(
            'Gemini video status failed for product %s, color %s: %s',
            product.pk,
            color_variant.name if color_variant else 'Default',
            exc,
        )
        return JsonResponse({
            'error': str(exc) if expose_details else 'Video status is temporarily unavailable.',
        }, status=502)


@csrf_exempt
@require_GET
def get_product_video_status(request, pk):
    product = get_object_or_404(Product, pk=pk, is_active=True)
    access_error = _check_product_access(request, product)
    if access_error:
        return access_error

    color_name = (request.GET.get('color_name') or '').strip()
    color_variant_id = request.GET.get('color_variant_id')
    if color_variant_id or color_name:
        color_variant = _get_active_color_variant(product, color_variant_id, color_name)
        if not color_variant:
            return JsonResponse({'error': 'The selected product color is unavailable.'}, status=404)
        return _get_video_status_response(product, color_variant=color_variant)
    return _get_video_status_response(product)


@csrf_exempt
@require_GET
def get_embedded_product_video_status(request, pk):
    product = get_object_or_404(Product, pk=pk, is_active=True)
    if not _validate_embed_token(request, product):
        return JsonResponse({'error': 'Invalid product embed token.'}, status=403)
    if product.client_id and not product.client.allow_video_view:
        return JsonResponse({'error': 'Video view is disabled for this storefront.'}, status=403)
    return _get_video_status_response(product, expose_details=False)


@csrf_exempt
@require_POST
def generate_customer_product_video(request, pk):
    product = get_object_or_404(Product, pk=pk, is_active=True)
    if not product.client_id or not _validate_customer_video_embed_token(request, product):
        return JsonResponse({'error': 'Invalid product embed token.'}, status=403)
    if not product.client.allow_video_view:
        return JsonResponse({'error': 'Video view is disabled for this storefront.'}, status=403)
    user, auth_error = _get_customer_video_user(request, product)
    if auth_error:
        return auth_error
    color_name = (request.POST.get('color_name') or '').strip() or 'Default'
    if (
        color_name != 'Default'
        and color_name != (product.color_name or '').strip()
        and not product.color_variants.filter(name=color_name, is_active=True).exists()
    ):
        return JsonResponse({'error': 'The selected product color is unavailable.'}, status=400)

    existing_job = CustomerProductVideo.objects.filter(
        customer=user,
        product=product,
        color_name=color_name,
    ).first()
    if existing_job and existing_job.status != 'failed':
        return JsonResponse({
            'error': 'You already have a video for this color.',
            'id': existing_job.pk,
            'status': existing_job.status,
        }, status=409)
    if not settings.GEMINI_API_KEY:
        return JsonResponse({'error': 'Video generation is not configured.'}, status=503)

    try:
        overlays = _get_customer_design_overlays(request)
        references = _compose_customer_video_references(product, color_name, overlays)
    except GeminiVideoError as exc:
        return JsonResponse({'error': str(exc)}, status=400)

    try:
        with transaction.atomic():
            video_job = CustomerProductVideo.objects.select_for_update().filter(
                customer=user,
                product=product,
                color_name=color_name,
            ).first()
            if video_job and video_job.status != 'failed':
                return JsonResponse({
                    'error': 'You already have a video for this color.',
                    'id': video_job.pk,
                    'status': video_job.status,
                }, status=409)
            if video_job:
                video_job.status = 'generating'
                video_job.error = None
                video_job.interaction_id = None
                video_job.save(update_fields=[
                    'status',
                    'error',
                    'interaction_id',
                    'updated_at',
                ])
            else:
                video_job = CustomerProductVideo.objects.create(
                    client=product.client,
                    product=product,
                    customer=user,
                    color_name=color_name,
                    status='generating',
                )
    except IntegrityError:
        existing_job = CustomerProductVideo.objects.filter(
            customer=user,
            product=product,
            color_name=color_name,
        ).first()
        if not existing_job:
            raise
        return JsonResponse({
            'error': 'You already have a video for this color.',
            'id': existing_job.pk,
            'status': existing_job.status,
        }, status=409)
    try:
        interaction_id = GeminiVideoService.create_video(references)
    except GeminiVideoError as exc:
        video_job.status = 'failed'
        video_job.error = str(exc)
        video_job.save(update_fields=['status', 'error', 'updated_at'])
        logger.warning(
            'Could not start personalized video %s for product %s and user %s: %s',
            video_job.pk,
            product.pk,
            user.pk,
            exc,
        )
        return JsonResponse({
            'id': video_job.pk,
            'status': 'failed',
            'error': 'Video generation could not be started. Please try again later.',
        }, status=502)

    video_job.interaction_id = interaction_id
    video_job.save(update_fields=['interaction_id', 'updated_at'])
    return JsonResponse({
        'id': video_job.pk,
        'status': video_job.status,
        'created_at': video_job.created_at.isoformat(),
    }, status=202)


def _customer_video_payload(video_job, include_error=True):
    return {
        'id': video_job.pk,
        'product_id': video_job.product_id,
        'product_name': video_job.product.name,
        'color_name': video_job.color_name,
        'status': video_job.status,
        'video_url': video_job.video.url if video_job.video else None,
        'error': video_job.error if include_error else None,
        'created_at': video_job.created_at.isoformat(),
    }


def _update_customer_video_status(video_job):
    if video_job.status != 'generating' or not video_job.interaction_id:
        return

    interaction = GeminiVideoService.get_interaction(video_job.interaction_id)
    provider_status = str(interaction.get('status') or '').lower()
    if provider_status not in ('completed', 'failed', 'cancelled', 'incomplete'):
        return
    if provider_status != 'completed':
        video_job.status = 'failed'
        video_job.error = _interaction_failure_message(interaction, provider_status)
        video_job.interaction_id = None
        video_job.save(update_fields=['status', 'error', 'interaction_id', 'updated_at'])
        return

    video_bytes = GeminiVideoService.extract_video(interaction)
    video_job.video.save(
        f'customer-{video_job.customer_id}-product-{video_job.product_id}-job-{video_job.pk}.mp4',
        ContentFile(video_bytes),
        save=False,
    )
    video_job.status = 'completed'
    video_job.interaction_id = None
    video_job.error = None
    video_job.save(update_fields=['video', 'status', 'interaction_id', 'error', 'updated_at'])


@csrf_exempt
@require_GET
def list_customer_product_videos(request, pk):
    product = get_object_or_404(Product, pk=pk, is_active=True)
    if not product.client_id or not _validate_customer_video_embed_token(request, product):
        return JsonResponse({'error': 'Invalid product embed token.'}, status=403)
    if not product.client.allow_video_view:
        return JsonResponse({'error': 'Video view is disabled for this storefront.'}, status=403)
    user, auth_error = _get_customer_video_user(request, product)
    if auth_error:
        return auth_error

    videos = CustomerProductVideo.objects.filter(product=product, customer=user)
    latest = list(videos[:20])
    return JsonResponse({
        'count': videos.count(),
        'videos': [_customer_video_payload(video) for video in latest],
    })


@csrf_exempt
@require_GET
def get_customer_product_video_status(request, pk, video_id):
    product = get_object_or_404(Product, pk=pk, is_active=True)
    if not product.client_id or not _validate_customer_video_embed_token(request, product):
        return JsonResponse({'error': 'Invalid product embed token.'}, status=403)
    if not product.client.allow_video_view:
        return JsonResponse({'error': 'Video view is disabled for this storefront.'}, status=403)
    user, auth_error = _get_customer_video_user(request, product)
    if auth_error:
        return auth_error
    video_job = get_object_or_404(
        CustomerProductVideo,
        pk=video_id,
        product=product,
        customer=user,
    )
    try:
        _update_customer_video_status(video_job)
    except GeminiVideoError as exc:
        logger.warning('Could not update personalized video %s status: %s', video_job.pk, exc)
        return JsonResponse({'error': 'Video status is temporarily unavailable.'}, status=502)
    return JsonResponse(_customer_video_payload(video_job))
