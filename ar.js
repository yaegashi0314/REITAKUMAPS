
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

// =====================================
// HTML要素
// =====================================

const arScreen = document.getElementById("arScreen");
const arView = document.getElementById("arView");

const arOpenButton = document.getElementById("arOpenButton");
const arCloseButton = document.getElementById("arCloseButton");

const arStartButton = document.getElementById("arStartButton");
const arResetButton = document.getElementById("arResetButton");

const arStatus = document.getElementById("arStatus");

const mapContainer = document.getElementById("mapContainer");
const cameraScreen = document.getElementById("cameraScreen");

// =====================================
// 端末判定
// =====================================

const isIOS =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" &&
     navigator.maxTouchPoints > 1);

const isAndroid = /Android/i.test(navigator.userAgent);

// =====================================
// Three.js基本設定
// =====================================

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(
    70,
    1,
    0.01,
    100
);

const renderer = new THREE.WebGLRenderer({
    alpha: true,
    antialias: true,
    powerPreference: "high-performance"
});

renderer.setPixelRatio(
    Math.min(window.devicePixelRatio || 1, 2)
);

renderer.setSize(
    arView.clientWidth || window.innerWidth,
    arView.clientHeight || window.innerHeight
);

renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType("local-floor");

renderer.outputColorSpace = THREE.SRGBColorSpace;

renderer.setClearColor(0x000000, 0);

arView.appendChild(renderer.domElement);

// =====================================
// ライト
// =====================================

const hemisphereLight = new THREE.HemisphereLight(
    0xffffff,
    0x777777,
    2
);

scene.add(hemisphereLight);

const directionalLight = new THREE.DirectionalLight(
    0xffffff,
    2
);

directionalLight.position.set(2, 5, 3);
scene.add(directionalLight);

// =====================================
// GLBモデル
// =====================================

const modelRoot = new THREE.Group();

modelRoot.visible = false;

scene.add(modelRoot);

let modelLoaded = false;

const loader = new GLTFLoader();

loader.load(
    "./models/cube.glb",

    (gltf) => {

        const model = gltf.scene;

        const box = new THREE.Box3().setFromObject(model);

        const size = new THREE.Vector3();
        const center = new THREE.Vector3();

        box.getSize(size);
        box.getCenter(center);

        const maxDimension = Math.max(
            size.x,
            size.y,
            size.z
        );

        if (maxDimension > 0) {

            // 最大サイズを約20cmにする
            const scale = 0.2 / maxDimension;

            model.scale.setScalar(scale);

            // モデルの底面を原点に合わせる
            model.position.set(
                -center.x * scale,
                -box.min.y * scale,
                -center.z * scale
            );
        }

        modelRoot.add(model);

        modelLoaded = true;

        arStatus.textContent =
            "3Dモデルの読み込みが完了しました。";

        console.log("GLBモデル読み込み成功");
    },

    undefined,

    (error) => {

        console.error("GLB読み込みエラー:", error);

        arStatus.textContent =
            "cube.glbを読み込めません。ファイルの場所を確認してください。";
    }
);

// =====================================
// 平面検出マーク
// =====================================

const reticleGeometry = new THREE.RingGeometry(
    0.08,
    0.12,
    32
);

reticleGeometry.rotateX(-Math.PI / 2);

const reticleMaterial = new THREE.MeshBasicMaterial({
    color: 0x00ff88,
    side: THREE.DoubleSide,
    depthTest: false
});

const reticle = new THREE.Mesh(
    reticleGeometry,
    reticleMaterial
);

reticle.matrixAutoUpdate = false;
reticle.visible = false;

reticle.renderOrder = 2;

scene.add(reticle);

// =====================================
// AR関連変数
// =====================================

let currentSession = null;

let hitTestSource = null;
let hitTestRequested = false;

let viewerSpace = null;

let arSupported = false;

// =====================================
// ARコントローラー
// =====================================

const controller = renderer.xr.getController(0);

scene.add(controller);

controller.addEventListener("select", () => {

    if (!currentSession) return;

    if (!reticle.visible) {

        arStatus.textContent =
            "床や机を認識してからタップしてください。";

        return;
    }

    if (!modelLoaded) {

        arStatus.textContent =
            "3Dモデルを読み込んでいます。";

        return;
    }

    // 検出した位置にモデルを配置
    modelRoot.position.setFromMatrixPosition(
        reticle.matrix
    );

    modelRoot.quaternion.setFromRotationMatrix(
        reticle.matrix
    );

    modelRoot.visible = true;

    arStatus.textContent =
        "キューブを配置しました！";

    console.log("3Dモデル配置成功");
});

// =====================================
// AR画面を開く
// =====================================

arOpenButton.addEventListener("click", () => {

    mapContainer.hidden = true;
    cameraScreen.hidden = true;

    arScreen.hidden = false;

    arOpenButton.classList.add("active");

    arOpenButton.setAttribute(
        "aria-pressed",
        "true"
    );

    if (isIOS) {

        arStatus.textContent =
            "iPhone用AR Quick Lookを起動できます。";

        arStartButton.textContent =
            "iPhone ARを起動";

        arResetButton.hidden = true;

    } else {

        arStatus.textContent = modelLoaded
            ? "ARを起動してください。"
            : "3Dモデルを読み込んでいます...";

        arStartButton.textContent =
            "ARを起動";

        arResetButton.hidden = false;
    }

    resizeRenderer();
});

// =====================================
// iPhone用AR Quick Look
// =====================================

function startIOSAR() {

    const anchor = document.createElement("a");

    anchor.rel = "ar";

    anchor.href = new URL(
        "./models/cube.usdz",
        window.location.href
    ).href;

    const image = document.createElement("img");

    image.src = "./icons/icon-192.png";
    image.alt = "ARモデル";

    anchor.appendChild(image);

    anchor.style.position = "fixed";
    anchor.style.left = "-10000px";

    document.body.appendChild(anchor);

    arStatus.textContent =
        "Apple AR Quick Lookを起動しています...";

    anchor.click();

    setTimeout(() => {
        anchor.remove();
    }, 3000);
}

// =====================================
// ARセッション終了
// =====================================

async function closeAR() {

    if (currentSession) {

        const session = currentSession;

        try {
            await session.end();
        } catch (error) {
            console.warn("AR終了処理:", error);
        }
    }

    arScreen.hidden = true;

    mapContainer.hidden = false;

    arOpenButton.classList.remove("active");

    arOpenButton.setAttribute(
        "aria-pressed",
        "false"
    );

    modelRoot.visible = false;
    reticle.visible = false;

    arStatus.textContent =
        "ARを終了しました。";

    arStartButton.disabled = false;

    resizeRenderer();
}

arCloseButton.addEventListener("click", closeAR);

// =====================================
// AR起動
// =====================================

arStartButton.addEventListener("click", async () => {

    // iPhone
    if (isIOS) {

        startIOSAR();

        return;
    }

    // WebXR対応確認
    if (!navigator.xr) {

        arStatus.textContent =
            "このブラウザはWebXRに対応していません。AndroidのChromeなどで確認してください。";

        return;
    }

    // HTTPS確認
    if (!window.isSecureContext) {

        arStatus.textContent =
            "ARにはHTTPS接続が必要です。";

        return;
    }

    // モデル確認
    if (!modelLoaded) {

        arStatus.textContent =
            "3Dモデルを読み込んでいます。少し待ってください。";

        return;
    }

    arStartButton.disabled = true;

    arStatus.textContent =
        "ARの対応状況を確認しています...";

    try {

        const supported =
            await navigator.xr.isSessionSupported(
                "immersive-ar"
            );

        if (!supported) {

            throw new Error(
                "この端末はimmersive-arに対応していません。"
            );
        }

        arStatus.textContent =
            "カメラを起動しています...";

        const session =
            await navigator.xr.requestSession(
                "immersive-ar",
                {
                    requiredFeatures: [
                        "hit-test"
                    ],

                    optionalFeatures: [
                        "local-floor",
                        "dom-overlay"
                    ],

                    domOverlay: {
                        root: arScreen
                    }
                }
            );

        currentSession = session;

        await renderer.xr.setSession(session);

        hitTestSource = null;
        hitTestRequested = false;
        viewerSpace = null;

        modelRoot.visible = false;
        reticle.visible = false;

        arStatus.textContent =
            "床や机にカメラを向けてください。緑色のマークが出たら画面をタップ！";

        // AR終了イベント
        session.addEventListener("end", () => {

            currentSession = null;

            hitTestSource = null;
            hitTestRequested = false;
            viewerSpace = null;

            reticle.visible = false;
            modelRoot.visible = false;

            arStartButton.disabled = false;

            arStatus.textContent =
                "ARを終了しました。";

        });

        // AR開始
        console.log("WebXR AR開始成功");

    } catch (error) {

        console.error("AR起動エラー:", error);

        arStatus.textContent =
            error.message || "ARを起動できませんでした。";

        arStartButton.disabled = false;
    }
});

// =====================================
// モデルリセット
// =====================================

arResetButton.addEventListener("click", () => {

    modelRoot.visible = false;

    arStatus.textContent =
        "キューブをリセットしました。";

});

// =====================================
// 平面検出
// =====================================

renderer.setAnimationLoop((time, frame) => {

    if (frame && currentSession) {

        // Hit Testの初期化
        if (!hitTestRequested) {

            hitTestRequested = true;

            const session = currentSession;

            session.requestReferenceSpace("viewer")

                .then((space) => {

                    viewerSpace = space;

                    return session.requestHitTestSource({
                        space: viewerSpace
                    });

                })

                .then((source) => {

                    if (currentSession === session) {

                        hitTestSource = source;
                    } else {

                        source.cancel();
                    }
                })

                .catch((error) => {

                    console.error(
                        "Hit Test初期化エラー:",
                        error
                    );

                    hitTestRequested = false;

                    arStatus.textContent =
                        "平面検出の準備に失敗しました。";
                });
        }

        // 平面検出結果
        if (hitTestSource) {

            const results =
                frame.getHitTestResults(
                    hitTestSource
                );

            if (results.length > 0) {

                const hit = results[0];

                const pose = hit.getPose(
                    renderer.xr.getReferenceSpace()
                );

                if (pose) {

                    reticle.visible = true;

                    reticle.matrix.fromArray(
                        pose.transform.matrix
                    );
                }

            } else {

                reticle.visible = false;
            }
        }
    }

    renderer.render(scene, camera);
});

// =====================================
// 画面サイズ変更
// =====================================

function resizeRenderer() {

    const width = arView.clientWidth;
    const height = arView.clientHeight;

    if (width <= 0 || height <= 0) {
        return;
    }

    camera.aspect = width / height;

    camera.updateProjectionMatrix();

    renderer.setSize(width, height);
}

window.addEventListener(
    "resize",
    resizeRenderer
);

// =====================================
// 初期状態
// =====================================

arStartButton.disabled = false;

arStatus.textContent =
    "3Dモデルを読み込んでいます...";

console.log("REITAKUMAPS AR初期化完了");
