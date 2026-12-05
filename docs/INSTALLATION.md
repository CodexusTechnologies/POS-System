# Installation and deployment guide

This guide takes you from a fresh computer to a Codexus POS installation ready for real customers.

## Requirements

* Node.js 22.5 or newer (Codexus POS uses the built in `node:sqlite` module), or Docker
* About 200 MB of disk space plus room for your data
* Any modern browser: Chrome, Edge, Firefox or Safari

## 1. Install on a single computer

This is the simplest setup for a shop with one or a few registers on the same network.

```bash
git clone https://github.com/CodexusTechnologies/POS-System.git
cd POS-System
npm install
npm run build
```

Create your configuration from the example and set a long random secret:

```bash
cp .env.example .env
```

| Setting | Meaning |
|:---|:---|
| `PORT` | Port the server listens on. Default 4000 |
| `JWT_SECRET` | Secret used to sign login sessions. Required in production |
| `JWT_EXPIRES_IN` | How long a login lasts. Default 12h |
| `DB_FILE` | Location of the database file |
| `SEED_DEMO` | Load the demo store on the very first start. Use `false` for a clean store |
| `CORS_ORIGIN` | Allowed origin when the web app is hosted on another domain |

Start the server with your settings:

```bash
export $(grep -v '^#' .env | xargs) && npm start
```

On Windows PowerShell, set each variable with `$env:JWT_SECRET="..."` and then run `npm start`.

Open `http://localhost:4000` on the same computer, or `http://COMPUTER_IP:4000` from other registers and tablets on the network.

## 2. First steps after installing

1. Sign in as `admin` with password `admin123`.
2. Go to **Team**, open your own account and set a new password and PIN.
3. Go to **Settings** and enter your store name, address, tax number, currency and receipt messages.
4. If you started with the demo store and want a clean start, stop the server, delete the `data` folder, set `SEED_DEMO=false` and start again.
5. Add your categories and products, or create them as stock arrives through **Purchasing**.
6. Add your team members with the right role.

## 3. Docker

```bash
JWT_SECRET=your_long_random_secret SEED_DEMO=false docker compose up -d
```

The database lives in the `pos-data` volume. To upgrade:

```bash
git pull
docker compose up -d --build
```

## 4. Cloud or company server

Codexus POS runs as a single Node.js process, so it works on any virtual server (for example a small Linux VM) or any platform that runs Docker containers.

Recommended production setup:

* Run the app with a process manager such as systemd or PM2, or with Docker
* Put a reverse proxy such as Nginx or Caddy in front of it to provide HTTPS
* Keep the `data` folder (or Docker volume) on persistent storage
* Schedule regular backups

Example Caddy configuration, which gets a free HTTPS certificate automatically:

```
pos.yourstore.com {
  reverse_proxy localhost:4000
}
```

Example systemd service:

```ini
[Unit]
Description=Codexus POS
After=network.target

[Service]
WorkingDirectory=/opt/codexus-pos
EnvironmentFile=/opt/codexus-pos/.env
ExecStart=/usr/bin/node --disable-warning=ExperimentalWarning server/src/index.js
Restart=always
User=codexus

[Install]
WantedBy=multi-user.target
```

## 5. Backups

* **From the app:** Settings, Backup, Download backup. This creates a complete and consistent copy of the database even while the store is trading.
* **From the server:** copy the database file while the server is stopped, or use the backup endpoint on a schedule.

To restore, stop the server, replace the database file with your backup and start the server again.

## 6. Upgrading

```bash
git pull
npm install
npm run build
```

Then restart the server. The database schema is updated automatically on start.

## 7. Troubleshooting

| Problem | Solution |
|:---|:---|
| `node:sqlite` not found | Upgrade Node.js to version 22.5 or newer |
| Other devices cannot connect | Allow port 4000 through the computer's firewall and use its network IP address |
| Everyone is signed out after a restart | Set a fixed `JWT_SECRET` |
| Receipt prints too small or too large | In the print dialog choose your thermal printer, set margins to none and scale to 100% |
| Forgot the admin password | Ask another administrator to reset it in Team. If there is none, contact Codexus Technologies support |
