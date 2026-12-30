@echo off
title Pulsa - no cierres esta ventana mientras juegas
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 goto falta
node -e "process.exit(Number(process.versions.node.split('.')[0])>=20?0:1)"
if errorlevel 1 goto falta
node programa\servidor.mjs
echo.
echo Pulsa se ha cerrado. La partida queda guardada.
pause
exit /b
:falta
echo.
echo  Falta Node.js (version 20 o superior). Es gratis y solo se instala una vez.
echo  Se abrira la pagina oficial: descarga la version LTS, instalala
echo  y vuelve a abrir INICIAR.bat.
echo.
pause
start "" https://nodejs.org/es/download
