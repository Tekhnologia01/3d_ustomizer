from django.db import migrations, models


def normalize_legacy_video_colors(apps, schema_editor):
    CustomerProductVideo = apps.get_model('customizer', 'CustomerProductVideo')
    CustomerProductVideo.objects.filter(color_name='').update(color_name='Default')


class Migration(migrations.Migration):

    dependencies = [
        ('customizer', '0031_productcolor_gemini_video'),
    ]

    operations = [
        migrations.RemoveConstraint(
            model_name='customerproductvideo',
            name='unique_customer_product_video',
        ),
        migrations.RunPython(
            normalize_legacy_video_colors,
            migrations.RunPython.noop,
        ),
        migrations.AddConstraint(
            model_name='customerproductvideo',
            constraint=models.UniqueConstraint(
                fields=('customer', 'product', 'color_name'),
                name='unique_customer_product_color_video',
            ),
        ),
    ]
