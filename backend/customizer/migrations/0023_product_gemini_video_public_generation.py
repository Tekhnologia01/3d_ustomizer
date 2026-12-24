from django.db import migrations, models


def mark_existing_video_requests_used(apps, schema_editor):
    Product = apps.get_model('customizer', 'Product')
    Product.objects.exclude(gemini_video_status='').update(
        gemini_video_public_generation_used=True,
    )
    Product.objects.exclude(gemini_video='').update(
        gemini_video_public_generation_used=True,
    )


class Migration(migrations.Migration):

    dependencies = [
        ('customizer', '0022_product_gemini_video'),
    ]

    operations = [
        migrations.AddField(
            model_name='product',
            name='gemini_video_public_generation_used',
            field=models.BooleanField(default=False),
        ),
        migrations.RunPython(mark_existing_video_requests_used, migrations.RunPython.noop),
    ]
