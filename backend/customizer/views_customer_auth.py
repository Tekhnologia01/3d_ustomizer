import hmac

from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.db import IntegrityError, transaction
from django.http import JsonResponse
from django.shortcuts import get_object_or_404
from rest_framework.decorators import api_view, throttle_classes
from rest_framework.throttling import AnonRateThrottle
from rest_framework_simplejwt.tokens import RefreshToken

from .models import Product, UserProfile


class CustomerAuthThrottle(AnonRateThrottle):
    rate = '5/min'


def _customer_auth_response(user):
    refresh = RefreshToken.for_user(user)
    return JsonResponse({
        'access': str(refresh.access_token),
        'refresh': str(refresh),
        'email': user.email,
        'name': user.get_full_name() or user.email,
    })


def _get_customer_product(pk, body):
    product = get_object_or_404(Product, pk=pk, is_active=True)
    token = body.get('embed_token')
    if not (
        product.client_id
        and isinstance(token, str)
        and product.embed_token
        and hmac.compare_digest(token, product.embed_token)
    ):
        return None, JsonResponse({'error': 'Invalid product embed token.'}, status=403)
    return product, None


@api_view(['POST'])
@throttle_classes([CustomerAuthThrottle])
def register_customer(request, pk):
    body = request.data if isinstance(request.data, dict) else None
    if body is None:
        return JsonResponse({'error': 'Invalid request body.'}, status=400)
    product, error = _get_customer_product(pk, body)
    if error:
        return error

    email = str(body.get('email', '')).strip().lower()
    password = body.get('password', '')
    name = str(body.get('name', '')).strip()
    try:
        validate_email(email)
    except ValidationError:
        return JsonResponse({'error': 'Enter a valid email address.'}, status=400)
    if not isinstance(password, str) or not password:
        return JsonResponse({'error': 'Password is required.'}, status=400)
    if len(name) > 150:
        return JsonResponse({'error': 'Name must be 150 characters or fewer.'}, status=400)
    if get_user_model().objects.filter(email__iexact=email).exists():
        return JsonResponse({
            'error': 'An account could not be created with those details. Please sign in or use another email.',
        }, status=400)

    User = get_user_model()
    user = User(username=email, email=email, first_name=name)
    try:
        validate_password(password, user)
    except ValidationError as exc:
        return JsonResponse({'error': ' '.join(exc.messages)}, status=400)

    try:
        with transaction.atomic():
            user.set_password(password)
            user.save()
            UserProfile.objects.create(
                user=user,
                client=product.client,
                role='end_user',
            )
    except IntegrityError:
        return JsonResponse({
            'error': 'An account could not be created with those details. Please sign in or use another email.',
        }, status=400)

    return _customer_auth_response(user)


@api_view(['POST'])
@throttle_classes([CustomerAuthThrottle])
def login_customer(request, pk):
    body = request.data if isinstance(request.data, dict) else None
    if body is None:
        return JsonResponse({'error': 'Invalid request body.'}, status=400)
    product, error = _get_customer_product(pk, body)
    if error:
        return error

    email = str(body.get('email', '')).strip().lower()
    password = body.get('password', '')
    User = get_user_model()
    account = User.objects.filter(email__iexact=email, is_active=True).first()
    user = authenticate(
        request,
        username=account.username if account else email,
        password=password if isinstance(password, str) else '',
    )
    profile = getattr(user, 'profile', None) if user else None
    if (
        not user
        or not profile
        or profile.role != 'end_user'
        or profile.client_id != product.client_id
    ):
        return JsonResponse({'error': 'Email or password is incorrect.'}, status=400)

    return _customer_auth_response(user)
