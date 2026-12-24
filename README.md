# 3d_ustomizer

## Persistent product image storage

Uploaded product and color-variant images are stored by Django's file storage under
`MEDIA_ROOT` (not in browser local storage). By default, this is `backend/media`.
For deployments with ephemeral application filesystems, attach a persistent volume
to the backend and set `DJANGO_MEDIA_ROOT` to that volume's mount path, for example:

```text
DJANGO_MEDIA_ROOT=/var/lib/3d-customizer/media
```

Keep the mount path stable across deploys and make sure the backend process can read
and write to it. The database stores the image path; the mounted volume must remain
available to the backend serving `/media/` URLs.