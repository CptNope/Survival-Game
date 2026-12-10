// Main game entry point
import { SurvivalGame } from './game.js';

// Variable to store the deferred PWA installation prompt
window.deferredPrompt = null;

// Handle PWA installation prompt
window.addEventListener('beforeinstallprompt', (e) => {
    // Prevent the mini-infobar from appearing on mobile
    e.preventDefault();
    // Store the event so it can be triggered later
    window.deferredPrompt = e;
    console.log('PWA installation prompt available');
});

// Handle successful installation
window.addEventListener('appinstalled', () => {
    // Clear the deferredPrompt variable
    window.deferredPrompt = null;
    console.log('PWA was installed');
});

// Start the game when the page loads
window.addEventListener("load", () => {
    // Initialize game
    try {
        const game = new SurvivalGame();
        window.game = game;
        game.scene.executeWhenReady(() => {
            // While the loading screen still covers the view.
            game.warmShaders();
            document.getElementById('loadingScreen').style.display = 'none';
        });
    } catch (error) {
        document.getElementById('loadingText').textContent = 'Unable to start. Check your connection and reload.';
    }
    console.log("Game initialized");
    
    // Check if running as installed PWA
    if (window.matchMedia('(display-mode: standalone)').matches) {
        console.log('Running as installed PWA');
    }
});

// Make SurvivalGame accessible from the console for debugging
window.SurvivalGame = SurvivalGame;
