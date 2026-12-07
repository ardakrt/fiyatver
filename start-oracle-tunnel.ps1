# Starts an SSH tunnel to Oracle self-hosted Supabase for FiyatVer:
# - PostgreSQL:       localhost:5432 -> oracle-sunucu:127.0.0.1:5432
# - Supabase Gateway: localhost:8000 -> oracle-sunucu:127.0.0.1:8000
Write-Host "Oracle FiyatVer SSH tuneli baslatiliyor (5432 + 8000)..." -ForegroundColor Cyan
ssh -N -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -o ServerAliveCountMax=3 -L 127.0.0.1:5432:127.0.0.1:5432 -L 127.0.0.1:8000:127.0.0.1:8000 oracle-sunucu
