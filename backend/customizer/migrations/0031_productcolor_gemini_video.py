from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('customizer', '0030_productcolor_3d_model'),
    ]

    operations = [
        migrations.AddField(
            model_name='productcolor',
            name='gemini_video',
            field=models.FileField(blank=True, null=True, upload_to='products/videos/colors/'),
        ),
        migrations.AddField(
            model_name='productcolor',
            name='gemini_video_interaction_id',
            field=models.CharField(blank=True, max_length=255, null=True),
        ),
        migrations.AddField(
            model_name='productcolor',
            name='gemini_video_status',
            field=models.CharField(blank=True, default='', max_length=20),
        ),
        migrations.AddField(
            model_name='productcolor',
            name='gemini_video_error',
            field=models.TextField(blank=True, null=True),
        ),
    ]
