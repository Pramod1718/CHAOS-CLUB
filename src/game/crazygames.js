const SDK_SCRIPT_URL = "https://sdk.crazygames.com/crazygames-sdk-v3.js";

export async function initializeCrazyGames({ onMuteChange = () => {} } = {}) {
  const sdk = window.CrazyGames?.SDK;
  if (!sdk) return null;

  try {
    await sdk.init();
    if (sdk.environment !== "local" && sdk.environment !== "crazygames") return null;

    const applySettings = (settings = sdk.game?.settings ?? {}) => {
      onMuteChange(Boolean(settings.muteAudio));
    };
    applySettings();
    sdk.game?.addSettingsChangeListener?.(applySettings);

    let storage = null;
    try {
      // Accessing the data module also verifies that Progress Save is enabled.
      sdk.data.getItem("__chaos_club_storage_check__");
      storage = sdk.data;
    } catch {
      // The game remains playable when Progress Save is not enabled in the portal.
    }

    return {
      sdk,
      storage,
      gameplayStart() {
        try { sdk.game?.gameplayStart?.(); } catch { /* SDK calls must never block gameplay. */ }
      },
      gameplayStop() {
        try { sdk.game?.gameplayStop?.(); } catch { /* SDK calls must never block gameplay. */ }
      },
      happyTime() {
        try { sdk.game?.happytime?.(); } catch { /* Optional platform celebration. */ }
      },
      updateRoom(room) {
        try { sdk.game?.updateRoom?.(room); } catch { /* Multiplayer SDK is optional. */ }
      },
      leftRoom() {
        try { sdk.game?.leftRoom?.(); } catch { /* Multiplayer SDK is optional. */ }
      }
    };
  } catch (error) {
    console.warn("CrazyGames SDK initialization failed. Continuing without platform features.", error);
    return null;
  }
}
