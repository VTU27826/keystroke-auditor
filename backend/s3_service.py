"""
S3 upload service — pushes raw keystroke exports to the org's private S3 bucket.
"""
import json
import logging
from datetime import datetime, timezone
from io import BytesIO
from typing import Optional

import boto3
from botocore.exceptions import ClientError

from config import Config

logger = logging.getLogger(__name__)


class S3Service:
    """Thin wrapper around boto3 S3 for org-scoped bucket operations."""

    def __init__(self):
        self.client = boto3.client(
            "s3",
            aws_access_key_id=Config.AWS_ACCESS_KEY_ID,
            aws_secret_access_key=Config.AWS_SECRET_ACCESS_KEY,
            region_name=Config.AWS_REGION,
        )

    def _bucket_name(self, org_slug: str) -> str:
        return f"{Config.S3_BUCKET_PREFIX}-{org_slug}"

    def ensure_bucket(self, org_slug: str) -> bool:
        """Create bucket if it doesn't exist. Returns True if ok."""
        bucket = self._bucket_name(org_slug)
        try:
            self.client.head_bucket(Bucket=bucket)
            return True
        except ClientError as e:
            if e.response["Error"]["Code"] == "404":
                try:
                    self.client.create_bucket(
                        Bucket=bucket,
                        CreateBucketConfiguration={
                            "LocationConstraint": Config.AWS_REGION
                        },
                    )
                    # Block public access by default
                    self.client.put_public_access_block(
                        Bucket=bucket,
                        PublicAccessBlockConfiguration={
                            "BlockPublicAcls": True,
                            "IgnorePublicAcls": True,
                            "BlockPublicPolicy": True,
                            "RestrictPublicBuckets": True,
                        },
                    )
                    logger.info("Created S3 bucket: %s", bucket)
                    return True
                except ClientError as create_err:
                    logger.error("Failed to create bucket %s: %s", bucket, create_err)
                    return False
            logger.error("Error checking bucket %s: %s", bucket, e)
            return False

    def upload_keystroke_log(
        self,
        org_slug: str,
        session_id: str,
        keystrokes: list[dict],
        start_time: datetime,
        end_time: datetime,
    ) -> Optional[str]:
        """
        Upload a batch of keystrokes to S3 as a JSON-Lines file.
        Returns the S3 object key on success, None on failure.
        """
        bucket = self._bucket_name(org_slug)

        # Build object key: org/session/YYYY/MM/DD/HH-session_id.jsonl
        ts = start_time.astimezone(timezone.utc)
        key = (
            f"{org_slug}/{session_id}/"
            f"{ts.strftime('%Y/%m/%d/%H')}-{session_id}.jsonl"
        )

        # Write JSON-Lines
        buf = BytesIO()
        for stroke in keystrokes:
            buf.write((json.dumps(stroke, default=str) + "\n").encode("utf-8"))
        buf.seek(0)

        try:
            self.client.upload_fileobj(
                buf,
                bucket,
                key,
                ExtraArgs={"ContentType": "application/x-ndjson"},
            )
            logger.info("Uploaded %d strokes to s3://%s/%s", len(keystrokes), bucket, key)
            return key
        except ClientError as e:
            logger.error("S3 upload failed: s3://%s/%s — %s", bucket, key, e)
            return None