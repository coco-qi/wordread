@echo off
chcp 65001 >nul
title WordRead 随身读单词 - 本地服务
cd /d "%~dp0"

set PORT=8080
echo ====================================================
echo   WordRead 随身读单词 正在启动...
echo ====================================================
echo.
echo   电脑访问：http://127.0.0.1:%PORT%  或  http://localhost:%PORT%
for /f "tokens=*" %%i in ('powershell -NoProfile -Command "(Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' -and $_.PrefixOrigin -ne 'WellKnown' } | Select-Object -First 1 -ExpandProperty IPAddress)"') do (
    echo   手机访问（同一Wi-Fi）：http://%%i:%PORT%
)
echo.
echo   提示：手机打开上方地址后，点击浏览器「添加到主屏幕」即可像 App 一样使用！
echo   按 Ctrl+C 可停止服务。
echo ====================================================
echo.

call python server.py %PORT% --open
pause
