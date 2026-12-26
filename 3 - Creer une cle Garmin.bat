@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo.
echo ===============================
echo   Creation de la cle Garmin
echo ===============================
echo.
where node >nul 2>nul
if errorlevel 1 goto :sans_node
if exist "node_modules\garmin-connect" goto :lancer
echo Premiere utilisation : installation du necessaire, une a deux minutes...
echo.
call npm ci --no-audit --no-fund
if errorlevel 1 goto :echec_installation
echo.
:lancer
node scripts/garmin-cle.mjs
goto :fin
:sans_node
echo Node.js n'est pas installe sur ce PC.
echo La page de telechargement va s'ouvrir : installe la version LTS,
echo puis relance ce fichier.
start "" https://nodejs.org/fr/download
goto :fin
:echec_installation
echo.
echo L'installation a echoue. Verifie la connexion internet et relance ce fichier.
:fin
echo.
echo Appuie sur une touche pour fermer.
pause >nul
