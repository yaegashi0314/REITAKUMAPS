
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
// iPhone判定
// =====================================

const isIOS =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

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
    antialias: true
});

renderer.setPixelRatio(
    Math.min(window.devicePixelRatio, 2)
);

renderer.setSize(
    arView.clientWidth || window.innerWidth,
    arView.clientHeight || window.innerHeight
);

renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType("local-floor");
renderer.setClearColor(0x000000, 0);

arView.appendChild(renderer.domElement);

// =====================================
// ライト
// =====================================

scene.add(
    new THREE.HemisphereLight(
        0xffffff,
        0x777777,
        2
    )
);

const directionalLight = new THREE.DirectionalLight(
    0xffffff,
    2
);

directionalLight.position.set(2, 5, 3);
scene.add(directionalLight);

// =====================================
// GLBモデル読み込み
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

        // モデルの大きさと中心を取得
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
            const scale = 0.2 / maxDimension;

            model.scale.setScalar(scale);

            // 底面を原点に合わせる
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
            "3Dモデルを読み込めません。models/cube.glbを確認してください。";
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
    side: THREE.DoubleSide
});

const reticle = new THREE.Mesh(
    reticleGeometry,
    reticleMaterial
);

reticle.matrixAutoUpdate = false;
reticle.visible = false;

scene.add(reticle);

// =====================================
// ARコントローラー
// =====================================

const controller = renderer.xr.getController(0);
scene.add(controller);

controller.addEventListener("select", () => {

    if (!reticle.visible || !modelLoaded) {
        return;
    }

    modelRoot.position.setFromMatrixPosition(
        reticle.matrix
    );

    modelRoot.quaternion.setFromRotationMatrix(
        reticle.matrix
    );

    modelRoot.visible = true;

    arStatus.textContent =
        "3Dモデルを配置しました！";

});

// =====================================
// AR関連変数
// =====================================

let currentSession = null;
let hitTestSource = null;
let hitTestRequested = false;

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
            "iPhone用ARを起動できます。";
        arStartButton.textContent = "iPhone ARを起動";
        arResetButton.hidden = true;
    } else {
        arStatus.textContent =
            modelLoaded
                ? "ARを起動してください。"
                : "3Dモデルを読み込んでいます...";
        arStartButton.textContent = "ARを起動";
        arResetButton.hidden = false;
    }

    resizeRenderer();
});

// =====================================
// iPhone用AR Quick Look
// =====================================

function startIOSAR() {

    const anchor = document.createElement("a");

    anchor.setAttribute("rel", "ar");

    anchor.href = new URL(
        "./models/cube.usdz",
        window.location.href
    ).href;

    const image = document.createElement("img");

    image.src = "./icons/icon-192.png";
    image.alt = "ARでモデルを表示";

    anchor.appendChild(image);

    anchor.style.position = "fixed";
    anchor.style.left = "-10000px";

    document.body.appendChild(anchor);

    arStatus.textContent =
        "Apple AR Quick Lookを起動しています...";

    // ユーザーのタップ操作から直接起動
    anchor.click();

    setTimeout(() => {
        anchor.remove();
    }, 2000);
}

// =====================================
// AR画面を閉じる
// =====================================

async function closeAR() {

    if (currentSession) {
        await currentSession.end();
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
}

arCloseButton.addEventListener("click", closeAR);

// =====================================
// AR起動
// =====================================

arStartButton.addEventListener("click", async () => {

    // iPhoneはApple AR Quick Lookを使用
    if (isIOS) {
        startIOSAR();
        return;
    }

    // AndroidなどはWebXRを使用
    if (!navigator.xr) {
        arStatus.textContent =
            "このブラウザはWebXRに対応していません。";
        return;
    }

    if (!window.isSecureContext) {
        arStatus.textContent =
            "HTTPS接続が必要です。";
        return;
    }

    if (!modelLoaded) {
        arStatus.textContent =
            "3Dモデルを読み込んでいます。少し待ってください。";
        return;
    }

    arStartButton.disabled = true;

    arStatus.textContent =
        "ARを起動しています...";

    try {

        const supported =
            await navigator.xr.isSessionSupported(
                "immersive-ar"
            );

        if (!supported) {
            throw new Error("WebXR AR非対応端末です。");
        }

        const session =
            await navigator.xr.requestSession(
                "immersive-ar",
                {
                    requiredFeatures: ["hit-test"],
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

        modelRoot.visible = false;
        reticle.visible = false;

        arStatus.textContent =
            "床や机にカメラを向けてください。緑のマークが出たらタップ！";

        session.addEventListener("end", () => {

            currentSession = null;
            hitTestSource = null;
            hitTestRequested = false;

            reticle.visible = false;
            modelRoot.visible = false;

            arStartButton.disabled = false;

            arStatus.textContent =
                "ARを終了しました。";

        });

    } catch (error) {

        console.error("AR起動エラー:", error);

        arStatus.textContent =
            "ARを起動できませんでした。端末の対応状況やカメラの許可を確認してください。";

        arStartButton.disabled = false;
    }
});

// =====================================
// モデルリセット
// =====================================

arResetButton.addEventListener("click", () => {

    modelRoot.visible = false;

    arStatus.textContent =
        "モデルをリセットしました。";

});

// =====================================
// 平面検出
// =====================================

renderer.setAnimationLoop((time, frame) => {

    if (frame && currentSession) {

        if (!hitTestRequested) {

            hitTestRequested = true;

            const session = currentSession;

            session.requestReferenceSpace("viewer")
                .then((viewerSpace) => {

                    return session.requestHitTestSource({
                        space: viewerSpace
                    });

                })
                .then((source) => {

                    if (currentSession === session) {
                        hitTestSource = source;
                    }

                })
                .catch((error) => {

                    console.error(
                        "平面検出エラー:",
                        error
                    );

                    arStatus.textContent =
                        "平面検出に失敗しました。";

                });
        }

        if (hitTestSource) {

            const results =
                frame.getHitTestResults(hitTestSource);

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

    if (width === 0 || height === 0) {
        return;
    }

    camera.aspect = width / height;
    camera.updateProjectionMatrix();

    renderer.setSize(width, height);
}

window.addEventListener("resize", resizeRenderer);

// =====================================
// 初期状態
// =====================================

arStartButton.disabled = false;

arStatus.textContent =
    "3Dモデルを読み込んでいます...";
