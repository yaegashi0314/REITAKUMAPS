"use strict";

(() => {
    // =========================
    // カメラ・AIの設定
    // =========================

    let cameraStream = null;
    let isCameraStarting = false;

    // 既存の物体検出モデル
    let detectionModel = null;

    // 植物分類モデル
    let plantModelReady = false;
    let latestPlantResult = null;

    let isDetecting = false;
    let isDetectionRunning = false;
    let detectionFrameId = null;

    let lastDetectionTime = 0;
    let lastPlantClassificationTime = 0;
    let cameraSessionId = 0;

    const DETECTION_INTERVAL = 300;
    const PLANT_CLASSIFICATION_INTERVAL = 1800;
    const MINIMUM_CONFIDENCE = 0.45;

    // =========================
    // HTML要素
    // =========================

    let cameraOpenButton;
    let cameraCloseButton;
    let cameraScreen;
    let cameraVideo;
    let cameraOverlay;
    let cameraGuide;
    let cameraInfo;
    let cameraStatus;

    let recognizedTreeName;
    let recognizedTreeDescription;

    // =========================
    // 物体名の日本語変換
    // =========================

    const objectNames = {
        person: "人",
        bicycle: "自転車",
        car: "車",
        motorcycle: "バイク",
        airplane: "飛行機",
        bus: "バス",
        train: "電車",
        truck: "トラック",
        boat: "ボート",

        bird: "鳥",
        cat: "猫",
        dog: "犬",
        horse: "馬",
        sheep: "羊",
        cow: "牛",
        elephant: "象",
        bear: "クマ",
        zebra: "シマウマ",
        giraffe: "キリン",

        backpack: "リュック",
        umbrella: "傘",
        handbag: "ハンドバッグ",
        suitcase: "スーツケース",

        bottle: "ボトル",
        cup: "カップ",
        fork: "フォーク",
        knife: "ナイフ",
        spoon: "スプーン",
        bowl: "ボウル",

        banana: "バナナ",
        apple: "リンゴ",
        sandwich: "サンドイッチ",
        orange: "オレンジ",
        broccoli: "ブロッコリー",
        carrot: "ニンジン",

        chair: "椅子",
        couch: "ソファ",
        pottedplant: "鉢植え",
        bed: "ベッド",
        diningtable: "テーブル",
        toilet: "トイレ",

        tv: "テレビ",
        laptop: "ノートパソコン",
        mouse: "マウス",
        remote: "リモコン",
        keyboard: "キーボード",
        cell_phone: "スマートフォン",

        microwave: "電子レンジ",
        oven: "オーブン",
        toaster: "トースター",
        sink: "シンク",
        refrigerator: "冷蔵庫",

        book: "本",
        clock: "時計",
        vase: "花瓶",
        scissors: "ハサミ",
        teddy_bear: "ぬいぐるみ",
        toothbrush: "歯ブラシ",

        traffic_light: "信号機",
        fire_hydrant: "消火栓",
        stop_sign: "停止標識",
        bench: "ベンチ"
    };

    // =========================
    // 初期化
    // =========================

    function initializeCamera() {
        cameraOpenButton = document.getElementById("cameraOpenButton");
        cameraCloseButton = document.getElementById("cameraCloseButton");
        cameraScreen = document.getElementById("cameraScreen");
        cameraVideo = document.getElementById("cameraVideo");
        cameraOverlay = document.getElementById("cameraOverlay");
        cameraGuide = document.getElementById("cameraGuide");
        cameraInfo = document.getElementById("cameraInfo");
        cameraStatus = document.getElementById("cameraStatus");

        recognizedTreeName =
            document.getElementById("recognizedTreeName");

        recognizedTreeDescription =
            document.getElementById("recognizedTreeDescription");

        const requiredElements = [
            cameraOpenButton,
            cameraCloseButton,
            cameraScreen,
            cameraVideo,
            cameraOverlay,
            cameraGuide,
            cameraInfo,
            recognizedTreeName,
            recognizedTreeDescription
        ];

        if (requiredElements.some(element => !element)) {
            console.error("カメラ機能に必要なHTML要素が見つかりません。");
            return;
        }

        cameraOpenButton.addEventListener("click", openCamera);
        cameraCloseButton.addEventListener("click", closeCamera);
        window.addEventListener("pagehide", stopCamera);

        cameraScreen.hidden = true;

        console.log("AIカメラ機能を初期化しました。");
    }

    // =========================
    // 外部スクリプトの読み込み
    // =========================

    function loadScript(url) {
        return new Promise((resolve, reject) => {
            const existingScript = Array.from(document.scripts)
                .find(script => script.src === url);

            if (existingScript) {
                if (existingScript.dataset.loaded === "true") {
                    resolve();
                    return;
                }

                existingScript.addEventListener(
                    "load",
                    resolve,
                    { once: true }
                );

                existingScript.addEventListener(
                    "error",
                    () => reject(
                        new Error("AIライブラリの読み込みに失敗しました。")
                    ),
                    { once: true }
                );

                return;
            }

            const script = document.createElement("script");
            script.src = url;
            script.async = true;

            script.onload = () => {
                script.dataset.loaded = "true";
                resolve();
            };

            script.onerror = () => {
                reject(
                    new Error(`スクリプトの読み込みに失敗しました: ${url}`)
                );
            };

            document.head.appendChild(script);
        });
    }

    // =========================
    // 既存の物体検出モデル
    // =========================

    async function loadDetectionModel() {
        if (detectionModel) {
            return detectionModel;
        }

        updateCameraStatus("物体認識AIを読み込んでいます...");

        if (!window.tf) {
            await loadScript(
                "https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js"
            );
        }

        if (!window.cocoSsd) {
            await loadScript(
                "https://cdn.jsdelivr.net/npm/@tensorflow-models/coco-ssd@2.2.3/dist/coco-ssd.min.js"
            );
        }

        await window.tf.ready();

        detectionModel = await window.cocoSsd.load({
            base: "lite_mobilenet_v2"
        });

        console.log("既存の物体検出モデルを読み込みました。");

        return detectionModel;
    }

    // =========================
    // 植物分類モデル
    // =========================

    async function loadPlantDetectionModel() {
        if (plantModelReady) {
            return true;
        }

        updateCameraStatus("植物認識AIを読み込んでいます...");

        const plantDetectorUrl = new URL(
            "./plant-detector.js",
            document.baseURI
        ).href;

        if (!window.PlantDetector) {
            await loadScript(plantDetectorUrl);
        }

        if (!window.PlantDetector) {
            throw new Error("plant-detector.js が読み込まれていません。");
        }

        await window.PlantDetector.load();

        plantModelReady = true;

        console.log("植物分類モデルを読み込みました。");

        return true;
    }

    // =========================
    // カメラ起動
    // =========================

    async function openCamera() {
        if (isCameraStarting || cameraStream) {
            return;
        }

        if (!navigator.mediaDevices?.getUserMedia) {
            showCameraError(
                "このブラウザではカメラを利用できません。HTTPS接続で開いているか確認してください。"
            );
            return;
        }

        isCameraStarting = true;
        cameraOpenButton.disabled = true;

        cameraScreen.hidden = false;
        cameraInfo.hidden = false;

        cameraGuide.textContent = "カメラを起動しています...";
        recognizedTreeName.textContent = "AIを準備しています...";

        recognizedTreeDescription.textContent =
            "物体認識と植物分類のモデルを読み込んでいます。初回は時間がかかる場合があります。";

        updateCameraStatus("カメラを起動しています...");

        try {
            cameraStream =
                await navigator.mediaDevices.getUserMedia({
                    audio: false,
                    video: {
                        facingMode: {
                            ideal: "environment"
                        },
                        width: {
                            ideal: 1280
                        },
                        height: {
                            ideal: 720
                        }
                    }
                });

            cameraVideo.srcObject = cameraStream;

            await cameraVideo.play();

            cameraGuide.textContent =
                "カメラに物体や植物を映してください";

            resizeOverlay();

            cameraVideo.addEventListener(
                "loadedmetadata",
                resizeOverlay
            );

            window.addEventListener("resize", resizeOverlay);

            // 既存の物体認識モデルを読み込む
            await loadDetectionModel();

            if (!cameraStream || cameraScreen.hidden) {
                return;
            }

            // 植物認識モデルを読み込む
            // 失敗しても通常の物体認識は続ける
            try {
                await loadPlantDetectionModel();
            } catch (plantError) {
                console.warn(
                    "植物認識モデルを読み込めませんでした:",
                    plantError
                );

                plantModelReady = false;

                updateCameraStatus(
                    "通常の物体認識は利用できます。植物AIの読み込みに失敗しました。"
                );
            }

            if (!cameraStream || cameraScreen.hidden) {
                return;
            }

            startDetection();

        } catch (error) {
            console.error("カメラ起動エラー:", error);

            stopCamera();

            if (
                error.name === "NotAllowedError" ||
                error.name === "PermissionDeniedError"
            ) {
                showCameraError(
                    "カメラの使用が許可されていません。ブラウザの設定からカメラを許可してください。"
                );

            } else if (error.name === "NotFoundError") {
                showCameraError(
                    "利用できるカメラが見つかりませんでした。"
                );

            } else if (error.name === "NotReadableError") {
                showCameraError(
                    "カメラを使用できません。他のアプリがカメラを使用していないか確認してください。"
                );

            } else {
                showCameraError(
                    "カメラまたはAIモデルを起動できませんでした。インターネット接続を確認してください。"
                );
            }

        } finally {
            isCameraStarting = false;
            cameraOpenButton.disabled = false;
        }
    }

    // =========================
    // AI物体検出開始
    // =========================

    function startDetection() {
        if (!detectionModel || !cameraStream) {
            return;
        }

        isDetecting = true;
        isDetectionRunning = false;

        lastDetectionTime = 0;
        lastPlantClassificationTime = 0;

        latestPlantResult = null;

        updateCameraStatus(
            plantModelReady
                ? "物体と植物を認識しています"
                : "物体を認識しています（植物AIは未使用）"
        );

        detectObjects();
    }

    // =========================
    // AI物体検出処理
    // =========================

    async function detectObjects() {
        if (!isDetecting || !cameraStream) {
            return;
        }

        detectionFrameId =
            requestAnimationFrame(detectObjects);

        const sessionAtStart = cameraSessionId;
        const now = performance.now();

        if (
            now - lastDetectionTime < DETECTION_INTERVAL ||
            isDetectionRunning
        ) {
            return;
        }

        lastDetectionTime = now;
        isDetectionRunning = true;

        try {
            if (
                !cameraVideo.videoWidth ||
                cameraVideo.readyState < 2
            ) {
                return;
            }

            const predictions =
                await detectionModel.detect(
                    cameraVideo,
                    20,
                    MINIMUM_CONFIDENCE
                );

            if (
                sessionAtStart !== cameraSessionId ||
                !isDetecting ||
                !cameraStream
            ) {
                return;
            }

            // 植物分類は約1.8秒ごとに実行
            const currentTime = performance.now();

            if (
                plantModelReady &&
                currentTime - lastPlantClassificationTime >=
                    PLANT_CLASSIFICATION_INTERVAL
            ) {
                lastPlantClassificationTime = currentTime;
                await classifyPlants();
            }

            if (
                sessionAtStart !== cameraSessionId ||
                !isDetecting ||
                !cameraStream
            ) {
                return;
            }

            drawDetections(predictions);
            updateDetectionInfo(predictions);

        } catch (error) {
            console.error("物体認識エラー:", error);

            updateCameraStatus(
                "物体認識中にエラーが発生しました"
            );

        } finally {
            if (sessionAtStart === cameraSessionId) {
                isDetectionRunning = false;
            }
        }
    }

    // =========================
    // 植物分類の実行
    // =========================

    async function classifyPlants() {
        if (
            !plantModelReady ||
            !window.PlantDetector ||
            !cameraVideo.videoWidth
        ) {
            return;
        }

        const sessionAtStart = cameraSessionId;

        try {
            const result =
                await window.PlantDetector.classify(cameraVideo);

            if (
                sessionAtStart !== cameraSessionId ||
                !isDetecting ||
                !cameraStream
            ) {
                return;
            }

            latestPlantResult = result;

        } catch (error) {
            console.warn("植物分類エラー:", error);
            latestPlantResult = null;
        }
    }

    // =========================
    // 認識枠の描画
    // =========================

    function drawDetections(predictions) {
        const context =
            cameraOverlay.getContext("2d");

        const width = cameraVideo.videoWidth;
        const height = cameraVideo.videoHeight;

        if (!width || !height) {
            return;
        }

        if (
            cameraOverlay.width !== width ||
            cameraOverlay.height !== height
        ) {
            cameraOverlay.width = width;
            cameraOverlay.height = height;
        }

        context.clearRect(0, 0, width, height);

        context.lineWidth = Math.max(3, width / 400);
        context.font =
            `${Math.max(18, width / 45)}px sans-serif`;

        // 既存の物体認識結果を描画
        predictions.forEach(prediction => {
            const [x, y, boxWidth, boxHeight] =
                prediction.bbox;

            const name =
                getJapaneseName(prediction.class);

            const percentage =
                Math.round(prediction.score * 100);

            const label =
                `${name} ${percentage}%`;

            context.strokeStyle = "#00e676";

            context.strokeRect(
                x,
                y,
                boxWidth,
                boxHeight
            );

            const labelWidth =
                context.measureText(label).width + 16;

            const labelHeight =
                Math.max(28, width / 30);

            const labelY =
                Math.max(0, y - labelHeight);

            context.fillStyle = "#00a85a";

            context.fillRect(
                x,
                labelY,
                labelWidth,
                labelHeight
            );

            context.fillStyle = "#ffffff";

            context.fillText(
                label,
                x + 8,
                labelY + labelHeight * 0.72
            );
        });

        // 植物分類結果を画面下部に表示
        if (latestPlantResult?.category) {
            const plantLabel =
                `植物分類：${latestPlantResult.category} ` +
                `${Math.round(latestPlantResult.probability * 100)}%`;

            const padding = 12;
            const labelHeight = Math.max(34, width / 28);

            const labelWidth = Math.min(
                context.measureText(plantLabel).width +
                    padding * 2,
                width - 24
            );

            const labelX = 12;
            const labelY =
                Math.max(8, height - labelHeight - 14);

            context.fillStyle =
                "rgba(21, 101, 192, 0.92)";

            context.fillRect(
                labelX,
                labelY,
                labelWidth,
                labelHeight
            );

            context.fillStyle = "#ffffff";

            context.fillText(
                plantLabel,
                labelX + padding,
                labelY + labelHeight * 0.7
            );
        }
    }

    // =========================
    // 認識結果の表示
    // =========================

    function updateDetectionInfo(predictions) {
        const bestPrediction = predictions.length
            ? predictions.reduce((best, current) =>
                current.score > best.score
                    ? current
                    : best
            )
            : null;

        const plantResult = latestPlantResult;

        // 植物が分類された場合
        if (plantResult?.category) {
            recognizedTreeName.textContent =
                `植物：${plantResult.category}`;

            const plantPercent =
                Math.round(plantResult.probability * 100);

            const plantSource = plantResult.label
                ? `AI判定ラベル：${plantResult.label}`
                : "画像全体から植物の種類を推定しています";

            const objectText = bestPrediction
                ? `同時に認識：${getJapaneseName(bestPrediction.class)} ` +
                  `（${Math.round(bestPrediction.score * 100)}%）`
                : "一般物体は検出されていません";

            recognizedTreeDescription.textContent =
                `植物分類の目安：約${plantPercent}% / ` +
                `${plantSource} / ${objectText}`;

            updateCameraStatus(
                `植物候補「${plantResult.category}」を分類しています`
            );

            return;
        }

        // 通常の物体が認識された場合
        if (bestPrediction) {
            const name =
                getJapaneseName(bestPrediction.class);

            const percentage =
                Math.round(bestPrediction.score * 100);

            recognizedTreeName.textContent = name;

            recognizedTreeDescription.textContent =
                `物体認識の精度：約${percentage}%` +
                (plantModelReady
                    ? " / 植物の種類はまだ判定できていません"
                    : " / 植物AIは利用できていません");

            updateCameraStatus(
                `${predictions.length}個の物体を検出しています`
            );

            return;
        }

        // 何も認識されていない場合
        recognizedTreeName.textContent =
            "物体を認識していません";

        recognizedTreeDescription.textContent =
            plantModelReady
                ? "木・花・草などをカメラに映してください。植物分類は画像全体から推定します。"
                : "カメラに物体を映してください。";

        updateCameraStatus(
            "カメラ映像を解析しています"
        );
    }

    // =========================
    // 日本語名の取得
    // =========================

    function getJapaneseName(className) {
        return objectNames[className] || className;
    }

    // =========================
    // カメラ状態の表示
    // =========================

    function updateCameraStatus(message) {
        if (cameraStatus) {
            cameraStatus.textContent = message;
        }
    }

    // =========================
    // カメラ終了
    // =========================

    function closeCamera() {
        stopCamera();

        cameraScreen.hidden = true;

        cameraGuide.textContent =
            "カメラに物体や植物を映してください";
    }

    function stopCamera() {
        // 非同期処理中の古い認識結果を無効化
        cameraSessionId++;

        isDetecting = false;

        if (detectionFrameId !== null) {
            cancelAnimationFrame(detectionFrameId);
            detectionFrameId = null;
        }

        if (cameraStream) {
            cameraStream.getTracks().forEach(track => {
                track.stop();
            });

            cameraStream = null;
        }

        if (cameraVideo) {
            cameraVideo.pause();
            cameraVideo.srcObject = null;

            cameraVideo.removeEventListener(
                "loadedmetadata",
                resizeOverlay
            );
        }

        window.removeEventListener(
            "resize",
            resizeOverlay
        );

        if (cameraOverlay) {
            const context =
                cameraOverlay.getContext("2d");

            context.clearRect(
                0,
                0,
                cameraOverlay.width,
                cameraOverlay.height
            );
        }

        latestPlantResult = null;
        isDetectionRunning = false;

        updateCameraStatus(
            "カメラは停止しています"
        );
    }

    // =========================
    // 認識枠のサイズ調整
    // =========================

    function resizeOverlay() {
        if (!cameraVideo || !cameraOverlay) {
            return;
        }

        const width = cameraVideo.videoWidth;
        const height = cameraVideo.videoHeight;

        if (!width || !height) {
            return;
        }

        cameraOverlay.width = width;
        cameraOverlay.height = height;

        const context =
            cameraOverlay.getContext("2d");

        context.clearRect(
            0,
            0,
            width,
            height
        );
    }

    // =========================
    // エラー表示
    // =========================

    function showCameraError(message) {
        cameraScreen.hidden = false;
        cameraGuide.textContent = message;
        cameraInfo.hidden = false;

        recognizedTreeName.textContent =
            "カメラを利用できません";

        recognizedTreeDescription.textContent =
            message;

        updateCameraStatus(
            "カメラの起動に失敗しました"
        );
    }

    // =========================
    // 初期化実行
    // =========================

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            initializeCamera
        );
    } else {
        initializeCamera();
    }

})();