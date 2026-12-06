@echo off
chcp 65001 >nul
title Black Hat analysis - Windows installer build
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Установите Node.js 22 LTS или новее и запустите этот файл снова.
  pause
  exit /b 1
)
call npm ci
if errorlevel 1 goto :failed
call npm test
if errorlevel 1 goto :failed
set CSC_IDENTITY_AUTO_DISCOVERY=false
call npm run dist:win
if errorlevel 1 goto :failed
echo.
echo Готово! Установщик находится в папке release.
explorer "%~dp0release"
pause
exit /b 0
:failed
echo.
echo Сборка не завершена. Проверьте сообщение об ошибке выше и подключение к интернету.
pause
exit /b 1
