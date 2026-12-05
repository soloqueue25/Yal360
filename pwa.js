const installButton = document.getElementById("install-app-button");
const installMessage = document.getElementById("install-message");
let installPrompt = null;

const isInstalled = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
if (isInstalled) installButton.hidden = true;

window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  installPrompt = event;
});

installButton.addEventListener("click", async () => {
  if (!installPrompt) {
    const isHostedSecurely = location.protocol === "https:" ||
      location.hostname === "localhost" ||
      location.hostname === "127.0.0.1";
    installMessage.textContent = isHostedSecurely
      ? "Installation isn't available in this browser yet."
      : "Open this app from localhost or HTTPS to install it.";
    return;
  }

  const prompt = installPrompt;
  installPrompt = null;
  installButton.disabled = true;
  try {
    await prompt.prompt();
    const choice = await prompt.userChoice;
    installMessage.textContent = choice.outcome === "accepted"
      ? "Finance-yal was installed."
      : "Installation was cancelled.";
  } catch (error) {
    console.error("Could not start app installation:", error);
    installMessage.textContent = "Could not start installation. Try your browser's install option.";
  } finally {
    installButton.disabled = false;
  }
});

window.addEventListener("appinstalled", () => {
  installButton.hidden = true;
  installMessage.textContent = "Finance-yal is installed.";
});

if ("serviceWorker" in navigator && window.isSecureContext) {
  navigator.serviceWorker.register("./service-worker.js").catch(error => {
    console.error("Could not register the app service worker:", error);
  });
}
