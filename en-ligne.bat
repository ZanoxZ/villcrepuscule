@echo off
rem Lance le serveur du jeu et cree un lien public temporaire (Cloudflare Quick Tunnel).
cd /d "%~dp0"
where node >nul 2>nul || (echo Installe d'abord Node.js depuis https://nodejs.org puis relance ce fichier. & pause & exit /b)
where cloudflared >nul 2>nul || (winget install --id Cloudflare.cloudflared -e & echo Ferme cette fenetre puis relance en-ligne.bat. & pause & exit /b)
call npm install
start "Serveur du jeu" cmd /k npm start
echo.
echo Envoie a tes amis l'adresse en https://....trycloudflare.com affichee ci-dessous.
cloudflared tunnel --url http://localhost:3000
pause
