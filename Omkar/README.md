# OMKAR GRAPHICS — Flask + SQLite Railway Build

Firebase is NOT used. Authentication and website data use Python Flask + SQLite.

## Local run

```bash
python -m pip install -r requirements.txt
python app.py
```

Open `http://127.0.0.1:5000/`.

## Railway deploy

1. Push/upload the complete project to GitHub.
2. Create a Railway service from that GitHub repository.
3. Railway will use `railway.toml` and start Gunicorn automatically.
4. Add a Railway Volume and mount it at `/data`. This is required for SQLite data to survive redeploys/restarts. Railway volumes provide persistent read/write storage for the running service.
5. In the service **Variables** tab, add:
   - `SQLITE_PATH=/data/omkar_graphics.db`
   - `SECRET_KEY=<long-random-secret>`
   - `ADMIN_EMAIL=<your-admin-email>`
   - `ADMIN_PASSWORD=<your-initial-admin-password>`
   - `MAX_UPLOAD_MB=120`
6. Redeploy after adding the volume and variables. The included `railway.toml` starts Gunicorn and uses `/api/health` as the healthcheck.

## Important

Do NOT upload `venv/`. The project installs dependencies from `requirements.txt`.

All `/api/*` endpoints return JSON, including API 404/405/413 errors, so the frontend does not try to parse an HTML error page as JSON.
