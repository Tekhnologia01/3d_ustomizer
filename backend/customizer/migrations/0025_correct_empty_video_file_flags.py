from django.db import migrations
from django.db.models import Q


def clear_flags_for_unrequested_products(apps, schema_editor):
    Product = apps.get_model('customizer', 'Product')
    Product.objects.filter(
        gemini_video_public_generation_used=True,
    ).filter(
        Q(gemini_video__isnull=True) | Q(gemini_video='')
    ).filter(
        Q(gemini_video_status='') | Q(gemini_video_status__isnull=True)
    ).update(gemini_video_public_generation_used=False)


class Migration(migrations.Migration):

    dependencies = [
        ('customizer', '0024_correct_empty_public_video_generation_flags'),
    ]

    operations = [
        migrations.RunPython(
            clear_flags_for_unrequested_products,
            migrations.RunPython.noop,
        ),
    ]
