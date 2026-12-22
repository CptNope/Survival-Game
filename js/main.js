import { warmPlaces } from './models/pois.js';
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
        if (new URLSearchParams(location.search).has('stats')) showFrameRate(game);
        game.scene.executeWhenReady(() => {
            // While the loading screen still covers the view.
            warmPlaces();
            game.explorationSystem.warmSites();
            game.pois.warmNearby();
            // Finish the initial terrain while covered. Yield between batches
            // so the tab stays responsive on slower machines.
            const prepare=()=>{
                const terrain=game.terrainSystem;
                const deadline=performance.now()+12;
                // Include the horizon. Otherwise its first uploads compete
                // with sprinting and the first turn out of the clearing.
                while (terrain.processChunkQueue(3)) {
                    if (performance.now()>=deadline) {
                        requestAnimationFrame(prepare);
                        return;
                    }
                }
                game.warmShaders();
                document.getElementById('loadingScreen').style.display = 'none';
            };
            prepare();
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

// Optional one-second samples, counting actual rendered frames. Menus pause the meter.
function showFrameRate(game) {
    const meter=document.createElement('output');
    meter.id='frame-rate';
    meter.style.cssText='position:fixed;bottom:12px;right:12px;z-index:9999;padding:6px 10px;background:#102219ed;color:#deefbc;border:1px solid #78917a;border-radius:6px;font:12px monospace;pointer-events:none';
    document.body.append(meter);
    let since=0,frames=0;
    game.scene.onAfterRenderObservable.add(()=>{
        if(game.paused||document.hidden){
            meter.hidden=true;
            since=frames=0;
            return;
        }
        const now=performance.now();
        if(!since){since=now;return;}
        frames++;
        const elapsed=now-since;
        if(elapsed<1000)return;
        meter.hidden=false;
        meter.value=`${(1000*frames/elapsed).toFixed(1)} FPS · ${(elapsed/frames).toFixed(1)} ms · ${game.quality.level}`;
        since=now;
        frames=0;
    });
}
