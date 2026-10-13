#!/bin/bash
# disaster_recovery_backup.sh
# 
# This script uses the Supabase CLI or Postgres pg_dump to backup the database securely.
# Run this via a daily cron job to ensure a cold backup of the ciphertexts.

set -e

DB_URL=$1
OUTPUT_FILE="vaultguru_backup_$(date +%F).sql"

if [ -z "$DB_URL" ]; then
  echo "Usage: ./disaster_recovery_backup.sh 'postgresql://postgres:password@db.supabase.co:5432/postgres'"
  exit 1
fi

echo "Starting encrypted vault backup..."
pg_dump "$DB_URL" -F p -f "$OUTPUT_FILE"

echo "Backup complete: $OUTPUT_FILE"
echo "Note: This dump contains ZERO plaintext passwords. All credentials remain encrypted."
