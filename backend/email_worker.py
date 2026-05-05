"""
Background email worker — sends keystroke digest emails to org owners
on a configurable schedule using APScheduler.
"""
import logging
import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from datetime import datetime, timezone, timedelta
from typing import Optional

from config import Config, MongoDB

logger = logging.getLogger(__name__)


class EmailWorker:
    """
    Handles building and sending keystroke digest emails.
    Called by APScheduler every EMAIL_INTERVAL_MINUTES.
    """

    def __init__(self):
        self.smtp_server = Config.SMTP_SERVER
        self.smtp_port = Config.SMTP_PORT
        self.smtp_user = Config.SMTP_USER
        self.smtp_pass = Config.SMTP_PASS
        self.sender = Config.SENDER_EMAIL

    def send_digest_for_org(self, org: dict) -> bool:
        """
        Query recent keystrokes for this org, build an email digest,
        and send it to the org owner.
        """
        db = MongoDB.get_db()
        org_id = str(org["_id"])
        owner_email = org["owner_email"]
        org_name = org["org_name"]

        # Time window: last EMAIL_INTERVAL_MINUTES
        since = datetime.now(timezone.utc) - timedelta(
            minutes=Config.EMAIL_INTERVAL_MINUTES
        )

        # Aggregate keystroke stats per session
        pipeline = [
            {"$match": {
                "org_id": org_id,
                "captured_at": {"$gte": since},
            }},
            {"$group": {
                "_id": "$session_id",
                "count": {"$sum": 1},
                "earliest": {"$min": "$captured_at"},
                "latest": {"$max": "$captured_at"},
            }},
            {"$sort": {"latest": -1}},
            {"$limit": 20},
        ]

        results = list(db.keystroke_logs.aggregate(pipeline))
        total_strokes = sum(r["count"] for r in results)

        if total_strokes == 0:
            logger.debug("No keystrokes for %s in last window, skipping email", org_name)
            return True  # Nothing to send is not a failure

        # Build email body
        html_rows = ""
        for r in results:
            session_id = r["_id"]
            window_start = r["earliest"].strftime("%Y-%m-%d %H:%M:%S UTC")
            html_rows += (
                f"<tr>"
                f"<td style='padding:6px;border-bottom:1px solid #ddd;'>{session_id[:12]}…</td>"
                f"<td style='padding:6px;border-bottom:1px solid #ddd;'>{r['count']:,}</td>"
                f"<td style='padding:6px;border-bottom:1px solid #ddd;'>{window_start}</td>"
                f"</tr>"
            )

        html = f"""
        <html>
        <body style="font-family:Arial,sans-serif;color:#333;">
            <h2>🔑 Keystroke Digest — {org_name}</h2>
            <p>Period: last {Config.EMAIL_INTERVAL_MINUTES} minutes</p>
            <p><strong>Total keystrokes captured: {total_strokes:,}</strong></p>
            <table style="width:100%;border-collapse:collapse;margin-top:12px;">
                <thead>
                    <tr style="background:#f5f5f5;">
                        <th style="padding:8px;text-align:left;">Session</th>
                        <th style="padding:8px;text-align:left;">Strokes</th>
                        <th style="padding:8px;text-align:left;">First Seen</th>
                    </tr>
                </thead>
                <tbody>
                    {html_rows}
                </tbody>
            </table>
            <p style="margin-top:20px;color:#888;font-size:12px;">
                This is an automated digest from Keystroke Auditor.
                Keystroke data is encrypted at rest and stored in your private S3 bucket.
            </p>
        </body>
        </html>
        """

        return self._send_email(
            to_addr=owner_email,
            subject=f"Keystroke Digest — {org_name} ({total_strokes:,} strokes)",
            html_body=html,
        )

    def _send_email(self, to_addr: str, subject: str, html_body: str) -> bool:
        """Low-level SMTP send."""
        try:
            msg = MIMEMultipart("alternative")
            msg["From"] = self.sender
            msg["To"] = to_addr
            msg["Subject"] = subject
            msg.attach(MIMEText(html_body, "html"))

            with smtplib.SMTP(self.smtp_server, self.smtp_port) as server:
                server.starttls()
                server.login(self.smtp_user, self.smtp_pass)
                server.send_message(msg)

            logger.info("Digest email sent to %s", to_addr)
            return True
        except Exception as exc:
            logger.error("Failed to send email to %s: %s", to_addr, exc)
            return False

    def send_alert_email(
        self, to_addr: str, org_name: str, alert_body: str
    ) -> bool:
        """Send a triggered alert email (keyword match, anomaly, etc.)."""
        subject = f"🚨 Keystroke Alert — {org_name}"
        html = f"""
        <html>
        <body style="font-family:Arial,sans-serif;">
            <h2 style="color:#d32f2f;">Alert Triggered — {org_name}</h2>
            <pre style="background:#f9f9f9;padding:12px;border-radius:4px;">{alert_body}</pre>
            <p style="color:#888;font-size:12px;">Keystroke Auditor — Insider Threat Monitoring</p>
        </body>
        </html>
        """
        return self._send_email(to_addr, subject, html)


# ──────────────────────────────────────────────
# Scheduled job runner (called by APScheduler)
# ──────────────────────────────────────────────


def run_digest_cycle():
    """Iterate all orgs and send digest emails. Called by scheduler."""
    db = MongoDB.get_db()
    worker = EmailWorker()
    orgs = db.organizations.find({"settings.email_digest_enabled": True})

    sent_count = 0
    for org in orgs:
        if worker.send_digest_for_org(org):
            sent_count += 1

    logger.info("Digest cycle complete — sent %d digests", sent_count)