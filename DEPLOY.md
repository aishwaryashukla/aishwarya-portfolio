# Hostinger Deployment Guide

Following these steps will deploy the latest changes from your GitHub repository to your Hostinger VPS and restart the Docker container.

### 1. Update Code from GitHub

SSH into the Hostinger VPS, go to the project directory (it lives in `/var/www`, not your home folder) and pull the latest changes:

```bash
cd /var/www/aishwarya-portfolio
git pull origin main
```

### 2. Verify Environment Variables

`docker-compose.yml` reads `.env.local`, so make sure that file exists and contains your Brevo API key. If you need to update it:

```bash
nano .env.local
```

Ensure it contains:

```text
BREVO_API_KEY=your_brevo_api_key
```

The Google Analytics measurement ID is set in `src/content/site.ts` (`googleAnalyticsId`), so it no longer needs to be in this file.

### 3. Build and Deploy with Docker Compose

Run this command to rebuild the production image (reflecting your new changes) and start the container in the background:

```bash
docker compose up -d --build
```

### 4. Useful Maintenance Commands

**Check logs:**

```bash
docker compose logs -f
```

**Stop the application:**

```bash
docker compose down
```

**Check running containers:**

```bash
docker ps
```

---
**Note:** After deployment, your changes will be instantly visible at [https://aishwaryashukla.info](https://aishwaryashukla.info) through your Nginx Proxy Manager setup.
