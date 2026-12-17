
import * as THREE from "three";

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
// Three.js 基本設定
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
    arView.clientWidth,
    arView.clientHeight
);

renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType("local-floor");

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
// キューブ作成
// =====================================

const cubeGeometry = new THREE.BoxGeometry(
    0.15,
    0.15,
    0.15
);

const cubeMaterial = new THREE.MeshStandardMaterial({
    color: 0x6a00d4,
    roughness: 0.4,
    metalness: 0.1
});

const cube = new THREE.Mesh(
    cubeGeometry,
    cubeMaterial
);

cube.visible = false;

scene.add(cube);


// =====================================
// 平面検出マーク
// =====================================

const reticleGeometry = new THREE.RingGeometry(
    0.08,
    0.12,
    32
);

// 水平面に表示するために回転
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

// タップした位置にキューブを配置
controller.addEventListener("select", () => {

    if (!reticle.visible) {
        return;
    }

    // 検出した平面の位置を取得
    cube.position.setFromMatrixPosition(
        reticle.matrix
    );

    // キューブを床の上に配置
    cube.position.y += 0.075;

    cube.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(0, 1, 0)
    );

    cube.visible = true;

    arStatus.textContent = "キューブを配置しました！";

});


// =====================================
// AR関連の変数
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
    arOpenButton.setAttribute("aria-pressed", "true");

    arStatus.textContent = "ARを起動してください。";

    resizeRenderer();

});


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
    arOpenButton.setAttribute("aria-pressed", "false");

    cube.visible = false;
    reticle.visible = false;

    arStatus.textContent = "ARを終了しました。";

}

arCloseButton.addEventListener("click", closeAR);


// =====================================
// AR起動
// =====================================

arStartButton.addEventListener("click", async () => {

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

    arStartButton.disabled = true;

    arStatus.textContent =
        "ARを起動しています...";

    try {

        const supported =
            await navigator.xr.isSessionSupported(
                "immersive-ar"
            );

        if (!supported) {

            arStatus.textContent =
                "この端末はARに対応していません。Android ChromeとARCore対応端末で試してください。";

            arStartButton.disabled = false;

            return;
        }

        // ARセッション開始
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

        cube.visible = false;
        reticle.visible = false;

        arStatus.textContent =
            "床や机にカメラを向けてください。緑のマークが出たらタップ！";

        // AR終了時
        session.addEventListener("end", () => {

            currentSession = null;
            hitTestSource = null;
            hitTestRequested = false;

            reticle.visible = false;
            cube.visible = false;

            arStartButton.disabled = false;

            arStatus.textContent =
                "ARを終了しました。";

        });

    } catch (error) {

        console.error("AR起動エラー:", error);

        arStatus.textContent =
            "ARを起動できませんでした。カメラの許可や端末の対応状況を確認してください。";

        arStartButton.disabled = false;

    }

});


// =====================================
// キューブをリセット
// =====================================

arResetButton.addEventListener("click", () => {

    cube.visible = false;

    arStatus.textContent =
        "キューブをリセットしました。";

});


// =====================================
// 平面検出
// =====================================

renderer.setAnimationLoop((time, frame) => {

    if (frame && currentSession) {

        // Hit Testの準備
        if (!hitTestRequested) {

            hitTestRequested = true;

            currentSession.requestReferenceSpace(
                "viewer"
            ).then((viewerSpace) => {

                return currentSession.requestHitTestSource({
                    space: viewerSpace
                });

            }).then((source) => {

                hitTestSource = source;

            }).catch((error) => {

                console.error(
                    "平面検出エラー:",
                    error
                );

                arStatus.textContent =
                    "平面検出に失敗しました。";

            });

        }

        // 平面検出結果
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
    "ARを起動してください。";
