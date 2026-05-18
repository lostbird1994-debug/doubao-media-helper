function setText(id, value) {
  const node = document.getElementById(id);
  if (node) {
    node.textContent = String(value);
  }
}

async function loadState() {
  try {
    const state = await chrome.runtime.sendMessage({ type: "GET_STATE" });

    setText("imageCount", state?.imageCount ?? 0);
    setText("videoCount", state?.videoCount ?? 0);
    setText("versionText", state?.version ?? "public");
    setText("statusText", "Ready");
  } catch (error) {
    setText("statusText", `Error: ${error.message}`);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  loadState();

  const openButton = document.getElementById("openDoubao");
  if (openButton) {
    openButton.addEventListener("click", async () => {
      await chrome.tabs.create({ url: "https://www.doubao.com/" });
    });
  }

  const refreshButton = document.getElementById("refreshState");
  if (refreshButton) {
    refreshButton.addEventListener("click", () => {
      loadState();
    });
  }
});
