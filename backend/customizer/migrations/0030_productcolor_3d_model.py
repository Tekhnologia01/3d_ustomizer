from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('customizer', '0029_client_allow_3d_view_client_allow_video_view'),
    ]

    operations = [
        migrations.AddField(
            model_name='productcolor',
            name='model_3d',
            field=models.FileField(blank=True, null=True, upload_to='models/colors/'),
        ),
        migrations.AddField(
            model_name='productcolor',
            name='tripo_model_url',
            field=models.URLField(blank=True, max_length=2000, null=True),
        ),
        migrations.AddField(
            model_name='productcolor',
            name='tripo_job_id',
            field=models.CharField(blank=True, max_length=255, null=True),
        ),
        migrations.AddField(
            model_name='productcolor',
            name='tripo_status',
            field=models.CharField(blank=True, max_length=100, null=True),
        ),
    ]
