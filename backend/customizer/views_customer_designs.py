import hmac
import json

from django.db import transaction
from django.http import JsonResponse
from django.shortcuts import get_object_or_404
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.authentication import JWTAuthentication

from .models import CustomerSavedDesign, Product

MAX_SAVED_DESIGN_BYTES = 20 * 1024 * 1024  # 20 MB JSON payload cap
MAX_SNAPSHOTS_PER_PRODUCT = 30


def _get_authenticated_customer(request, product):
    try:
        auth_tuple = JWTAuthentication().authenticate(request)
    except AuthenticationFailed:
        return None, JsonResponse({'error': 'Please sign in again to continue.'}, status=401)

    if not auth_tuple:
        return None, JsonResponse({'error': 'Please sign in to access saved designs.'}, status=401)

    user, _ = auth_tuple
    profile = getattr(user, 'profile', None)
    if (
        user.is_staff
        or not profile
        or profile.role != 'end_user'
        or profile.client_id != product.client_id
    ):
        return None, JsonResponse({'error': 'This customer account cannot access designs for this storefront.'}, status=403)
    return user, None


def _validate_embed_token(product, token):
    return bool(
        product.client_id
        and isinstance(token, str)
        and product.embed_token
        and hmac.compare_digest(token, product.embed_token)
    )


def _design_summary(design_data):
    side_objects = design_data.get('sideObjects', {}) if isinstance(design_data, dict) else {}
    if not isinstance(side_objects, dict):
        return {'layer_count': 0, 'sides': []}
    sides = []
    layer_count = 0
    for side, items in side_objects.items():
        if isinstance(items, list) and len(items) > 0:
            sides.append(str(side))
            layer_count += len(items)
    return {'layer_count': layer_count, 'sides': sides}


def _serialize_design(design, include_data=False):
    summary = _design_summary(design.design_data)
    payload = {
        'id': design.pk,
        'product_id': design.product_id,
        'name': design.name,
        'is_autosave': design.is_autosave,
        'color_name': design.color_name,
        'imprint_method': design.imprint_method,
        'imprint_color': design.imprint_color,
        'pms_number': design.pms_number,
        'active_side': design.active_side,
        'thumbnail': design.thumbnail,
        'layer_count': summary['layer_count'],
        'sides': summary['sides'],
        'created_at': design.created_at.isoformat(),
        'updated_at': design.updated_at.isoformat(),
    }
    if include_data:
        payload['design_data'] = design.design_data or {}
    return payload


@csrf_exempt
@require_http_methods(['GET', 'POST'])
def customer_designs(request, pk):
    product = get_object_or_404(Product, pk=pk, is_active=True)
    user, auth_error = _get_authenticated_customer(request, product)
    if auth_error:
        return auth_error

    if request.method == 'GET':
        token = request.GET.get('embed_token', '')
        if not _validate_embed_token(product, token):
            return JsonResponse({'error': 'Invalid product embed token.'}, status=403)

        qs = CustomerSavedDesign.objects.filter(product=product, customer=user)
        autosave = qs.filter(is_autosave=True).order_by('-updated_at').first()
        snapshots = list(qs.filter(is_autosave=False).order_by('-updated_at', '-created_at')[:MAX_SNAPSHOTS_PER_PRODUCT])
        return JsonResponse({
            'autosave': _serialize_design(autosave, include_data=True) if autosave else None,
            'snapshots': [_serialize_design(item, include_data=False) for item in snapshots],
        })

    # POST: save autosave draft or named snapshot
    if len(request.body or b'') > MAX_SAVED_DESIGN_BYTES:
        return JsonResponse({'error': 'Design data is too large to save.'}, status=413)

    try:
        body = json.loads(request.body.decode('utf-8') or '{}')
    except (ValueError, UnicodeDecodeError):
        return JsonResponse({'error': 'Invalid JSON payload.'}, status=400)

    if not isinstance(body, dict):
        return JsonResponse({'error': 'Invalid request body.'}, status=400)

    if not _validate_embed_token(product, body.get('embed_token', '')):
        return JsonResponse({'error': 'Invalid product embed token.'}, status=403)

    design_data = body.get('design_data')
    if not isinstance(design_data, dict):
        return JsonResponse({'error': 'design_data must be an object.'}, status=400)

    is_autosave = bool(body.get('is_autosave', False))
    raw_name = str(body.get('name') or '').strip()
    name = 'Auto-saved draft' if is_autosave else (raw_name[:120] or 'Saved design')
    color_name = str(body.get('color_name') or '').strip()[:100]
    imprint_method = str(body.get('imprint_method') or '').strip()[:100]
    imprint_color = str(body.get('imprint_color') or '').strip()[:100]
    pms_number = str(body.get('pms_number') or '').strip()[:100]
    active_side = str(body.get('active_side') or 'front').strip()[:100]
    thumbnail = body.get('thumbnail')
    if thumbnail is not None and not isinstance(thumbnail, str):
        thumbnail = None
    if thumbnail and len(thumbnail) > 3 * 1024 * 1024:
        thumbnail = None

    fields = {
        'client': product.client,
        'name': name,
        'color_name': color_name,
        'imprint_method': imprint_method,
        'imprint_color': imprint_color,
        'pms_number': pms_number,
        'active_side': active_side,
        'design_data': design_data,
        'thumbnail': thumbnail,
    }

    with transaction.atomic():
        if is_autosave:
            existing = (
                CustomerSavedDesign.objects.select_for_update()
                .filter(product=product, customer=user, is_autosave=True)
                .order_by('-updated_at')
                .first()
            )
            if existing:
                for key, value in fields.items():
                    setattr(existing, key, value)
                existing.save()
                saved = existing
            else:
                saved = CustomerSavedDesign.objects.create(
                    product=product,
                    customer=user,
                    is_autosave=True,
                    **fields,
                )
        else:
            saved = CustomerSavedDesign.objects.create(
                product=product,
                customer=user,
                is_autosave=False,
                **fields,
            )
            # Keep the most recent snapshots to avoid unbounded growth
            stale_ids = list(
                CustomerSavedDesign.objects.filter(
                    product=product,
                    customer=user,
                    is_autosave=False,
                )
                .order_by('-updated_at', '-created_at')
                .values_list('pk', flat=True)[MAX_SNAPSHOTS_PER_PRODUCT:]
            )
            if stale_ids:
                CustomerSavedDesign.objects.filter(pk__in=stale_ids).delete()

    return JsonResponse(_serialize_design(saved, include_data=False), status=200 if is_autosave else 201)


@csrf_exempt
@require_http_methods(['GET', 'DELETE'])
def customer_design_detail(request, pk, design_id):
    product = get_object_or_404(Product, pk=pk, is_active=True)
    token = request.GET.get('embed_token', '')
    if not _validate_embed_token(product, token):
        return JsonResponse({'error': 'Invalid product embed token.'}, status=403)

    user, auth_error = _get_authenticated_customer(request, product)
    if auth_error:
        return auth_error

    design = get_object_or_404(
        CustomerSavedDesign,
        pk=design_id,
        product=product,
        customer=user,
    )

    if request.method == 'DELETE':
        design.delete()
        return JsonResponse({'deleted': True, 'id': design_id})

    return JsonResponse(_serialize_design(design, include_data=True))
