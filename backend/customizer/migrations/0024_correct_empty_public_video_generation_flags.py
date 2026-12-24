from django.db import migrations
from django.db.models import Q


def clear_flags_for_unrequested_products(apps, schema_editor):
    Product = apps.get_model('customizer', 'Product')
    Product.objects.filter(
        gemini_video_public_generation_used=True,
        gemini_video__isnull=True,
    ).filter(
        Q(gemini_video_status='') | Q(gemini_video_status__isnull=True)
    ).update(gemini_video_public_generation_used=False)


class Migration(migrations.Migration):

    dependencies = [
        ('customizer', '0023_product_gemini_video_public_generation'),
    ]

    operations = [
        migrations.RunPython(
            clear_flags_for_unrequested_products,
            migrations.RunPython.noop,
        ),
    ]
