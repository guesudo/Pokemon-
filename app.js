const STORAGE_KEY = "pokemon_tcg_collection_v1";

// Opcional: si usas Supabase, reemplaza estos valores o conecta tu cliente
const SUPABASE_CONFIG = {
  url: "",
  anonKey: "",
  table: "tcg_cards"
};

const startCameraBtn = document.getElementById("startCameraBtn");
const captureCardBtn = document.getElementById("captureCardBtn");
const cameraPreview = document.getElementById("cameraPreview");
const captureCanvas = document.getElementById("captureCanvas");
const capturedPreview = document.getElementById("capturedPreview");
const statusText = document.getElementById("statusText");
const cardForm = document.getElementById("cardForm");
const collectionList = document.getElementById("collectionList");
const totalCardsCount = document.getElementById("totalCardsCount");
const clearAllBtn = document.getElementById("clearAllBtn");
const installBtn = document.getElementById("installBtn");

let activeStream = null;
let deferredInstallPrompt = null;

function setStatus(msg) {
  statusText.textContent = msg;
}

function loadCollection() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (err) {
    console.error("Error leyendo colección local:", err);
    return [];
  }
}

function saveCollection(items) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

function renderCollection() {
  const items = loadCollection();
  const totalQty = items.reduce((acc, item) => acc + (Number(item.quantity) || 1), 0);
  totalCardsCount.textContent = String(totalQty);
  collectionList.innerHTML = "";

  if (!items.length) {
    collectionList.innerHTML = '<li class="collection-item"><span>Aún no tienes cartas guardadas.</span></li>';
    return;
  }

  items.forEach((item, index) => {
    const li = document.createElement("li");
    li.className = "collection-item";

    const info = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = `${item.name} (x${item.quantity || 1})`;

    const meta = document.createElement("span");
    const details = [item.set, item.number, item.rarity].filter(Boolean).join(" · ");
    meta.textContent = details || "Sin detalles adicionales";

    info.appendChild(title);
    info.appendChild(meta);

    const actions = document.createElement("div");
    actions.className = "item-actions";

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn btn-danger-outline";
    delBtn.textContent = "Eliminar";
    delBtn.addEventListener("click", () => {
      const updated = loadCollection().filter((_, i) => i !== index);
      saveCollection(updated);
      renderCollection();
    });

    actions.appendChild(delBtn);
    li.appendChild(info);
    li.appendChild(actions);
    collectionList.appendChild(li);
  });
}

async function startCamera() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    setStatus("Cámara no disponible: abre la app en HTTPS, localhost o dentro de Capacitor.");
    return;
  }

  try {
    if (activeStream) {
      activeStream.getTracks().forEach((track) => track.stop());
    }

    const constraints = {
      video: {
        facingMode: { ideal: "environment" },
        width: { ideal: 1280 },
        height: { ideal: 720 }
      },
      audio: false
    };

    activeStream = await navigator.mediaDevices.getUserMedia(constraints);
    cameraPreview.srcObject = activeStream;
    await cameraPreview.play();
    captureCardBtn.disabled = false;
    setStatus("Cámara trasera activa. Alinea la carta dentro del marco.");
  } catch (err) {
    console.error("Error de cámara:", err);
    setStatus(`No se pudo abrir la cámara (${err.name || "error"}). Revisa permisos en Android.`);
  }
}

function captureCard() {
  if (!cameraPreview.videoWidth || !cameraPreview.videoHeight) {
    setStatus("Espera a que la cámara cargue el video antes de capturar.");
    return;
  }

  captureCanvas.width = cameraPreview.videoWidth;
  captureCanvas.height = cameraPreview.videoHeight;
  const ctx = captureCanvas.getContext("2d");
  ctx.drawImage(cameraPreview, 0, 0, captureCanvas.width, captureCanvas.height);

  const dataUrl = captureCanvas.toDataURL("image/jpeg", 0.85);
  capturedPreview.src = dataUrl;
  capturedPreview.classList.remove("hidden");
  setStatus("Captura tomada. Completa los datos de la carta para guardarla.");
}

async function syncToSupabaseIfConfigured(card) {
  if (!SUPABASE_CONFIG.url || !SUPABASE_CONFIG.anonKey) return;
  try {
    await fetch(`${SUPABASE_CONFIG.url}/rest/v1/${SUPABASE_CONFIG.table}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SUPABASE_CONFIG.anonKey,
        Authorization: `Bearer ${SUPABASE_CONFIG.anonKey}`,
        Prefer: "return=minimal"
      },
      body: JSON.stringify(card)
    });
  } catch (err) {
    console.warn("No se pudo sincronizar con Supabase:", err);
  }
}

cardForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = document.getElementById("cardName").value.trim();
  if (!name) return;

  const newCard = {
    name,
    set: document.getElementById("cardSet").value.trim(),
    number: document.getElementById("cardNumber").value.trim(),
    rarity: document.getElementById("cardRarity").value.trim(),
    quantity: Math.max(1, Number(document.getElementById("cardQuantity").value) || 1),
    createdAt: new Date().toISOString()
  };

  const items = loadCollection();
  items.unshift(newCard);
  saveCollection(items);
  renderCollection();
  await syncToSupabaseIfConfigured(newCard);

  cardForm.reset();
  document.getElementById("cardQuantity").value = "1";
  setStatus(`Carta "${name}" guardada en tu colección.`);
});

clearAllBtn.addEventListener("click", () => {
  saveCollection([]);
  renderCollection();
  setStatus("Colección limpiada.");
});

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  installBtn.classList.remove("hidden");
});

installBtn.addEventListener("click", async () => {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  installBtn.classList.add("hidden");
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((err) => {
      console.error("Error registrando Service Worker:", err);
    });
  });
}

startCameraBtn.addEventListener("click", startCamera);
captureCardBtn.addEventListener("click", captureCard);
renderCollection();
async function fetchPokemonSets() {
  try {
    const response = await fetch(
      'https://api.pokemontcg.io/v2/sets'
    );
    if (!response.ok)
      throw new Error('Error al conectar con API');

    const data = await response.json();
    console.log('Sets cargados:', data.data);
    return data.data;
  } catch (error) {
    console.error('Error al obtener los sets:', error);
    return [];
  }
}

fetchPokemonSets();
