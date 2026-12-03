
"use strict";

(() => {

    // =========================
    // カメラ・AIの設定
    // =========================

    let cameraStream = null;
    let isCameraStarting = false;

    let detectionModel = null;
    let isDetecting = false;
    let isDetectionRunning = false;

    let detectionFrameId = null;
    let lastDetectionTime = 0;

    const DETECTION_INTERVAL = 300;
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

        cameraOpenButton =
            document.getElementById("cameraOpenButton");

        cameraCloseButton =
            document.getElementById("cameraCloseButton");

        cameraScreen =
            document.getElementById("cameraScreen");

        cameraVideo =
            document.getElementById("cameraVideo");

        cameraOverlay =
            document.getElementById("cameraOverlay");

        cameraGuide =
            document.getElementById("cameraGuide");

        cameraInfo =
            document.getElementById("cameraInfo");

        cameraStatus =
            document.getElementById("cameraStatus");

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

            console.error(
                "カメラ機能に必要なHTML要素が見つかりません。"
            );

            return;
        }

        cameraOpenButton.addEventListener(
            "click",
            openCamera
        );

        cameraCloseButton.addEventListener(
            "click",
            closeCamera
        );

        window.addEventListener(
            "pagehide",
            stopCamera
        );

        cameraScreen.hidden = true;

        console.log("AIカメラ機能を初期化しました。");
    }

    // =========================
    // AIライブラリの読み込み
    // =========================

    function loadScript(url) {

        return new Promise((resolve, reject) => {

            const script = document.createElement("script");

            script.src = url;
            script.async = true;

            script.onload = resolve;

            script.onerror = () => {
                reject(
                    new Error("AIライブラリの読み込みに失敗しました。")
                );
            };

            document.head.appendChild(script);

        });
    }

    async function loadDetectionModel() {

        if (detectionModel) {
            return detectionModel;
        }

        updateCameraStatus(
            "AIライブラリを読み込んでいます..."
        );

        // TensorFlow.js
        if (!window.tf) {

            await loadScript(
                "https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js"
            );

        }

        // COCO-SSD
        if (!window.cocoSsd) {

            await loadScript(
                "https://cdn.jsdelivr.net/npm/@tensorflow-models/coco-ssd@2.2.3/dist/coco-ssd.min.js"
            );

        }

        updateCameraStatus(
            "AIモデルを読み込んでいます..."
        );

        await window.tf.ready();

        detectionModel = await window.cocoSsd.load({
            base: "lite_mobilenet_v2"
        });

        updateCameraStatus(
            "AI物体認識の準備が完了しました"
        );

        console.log(
            "AI物体認識モデルの読み込みに成功しました。"
        );

        return detectionModel;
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

        cameraGuide.textContent =
            "カメラを起動しています...";

        recognizedTreeName.textContent =
            "物体を認識しています...";

        recognizedTreeDescription.textContent =
            "カメラに物体を映してください。";

        updateCameraStatus(
            "カメラを起動しています..."
        );

        try {

            // カメラの取得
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
                "カメラに物体を映してください";

            resizeOverlay();

            cameraVideo.addEventListener(
                "loadedmetadata",
                resizeOverlay
            );

            window.addEventListener(
                "resize",
                resizeOverlay
            );

            // AIモデル読み込み
            try {

                await loadDetectionModel();

                // カメラを閉じていた場合は検出を開始しない
                if (!cameraStream || cameraScreen.hidden) {
                    return;
                }

                startDetection();

            } catch (error) {

                console.error(
                    "AIモデル読み込みエラー:",
                    error
                );

                updateCameraStatus(
                    "AIモデルを読み込めませんでした"
                );

                recognizedTreeName.textContent =
                    "AIを利用できません";

                recognizedTreeDescription.textContent =
                    "インターネット接続を確認して、もう一度カメラを開いてください。";

            }

        } catch (error) {

            console.error(
                "カメラ起動エラー:",
                error
            );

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
                    "カメラを起動できませんでした。ブラウザの設定を確認してください。"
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

        updateCameraStatus(
            "AIが物体を認識しています"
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

            // カメラ映像から物体を検出
            const predictions =
                await detectionModel.detect(
                    cameraVideo,
                    20,
                    MINIMUM_CONFIDENCE
                );

            if (!isDetecting || !cameraStream) {
                return;
            }

            // 検出結果を描画
            drawDetections(predictions);

            // 認識結果を表示
            updateDetectionInfo(predictions);

        } catch (error) {

            console.error(
                "物体認識エラー:",
                error
            );

            updateCameraStatus(
                "物体認識中にエラーが発生しました"
            );

        } finally {

            isDetectionRunning = false;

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

        context.clearRect(
            0,
            0,
            width,
            height
        );

        context.lineWidth = Math.max(
            3,
            width / 400
        );

        context.font =
            `${Math.max(18, width / 45)}px sans-serif`;

        predictions.forEach(prediction => {

            const [x, y, boxWidth, boxHeight] =
                prediction.bbox;

            const name =
                getJapaneseName(prediction.class);

            const percentage =
                Math.round(prediction.score * 100);

            const label =
                `${name} ${percentage}%`;

            // 認識枠
            context.strokeStyle = "#00e676";

            context.strokeRect(
                x,
                y,
                boxWidth,
                boxHeight
            );

            // ラベル背景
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

            // ラベル文字
            context.fillStyle = "#ffffff";

            context.fillText(
                label,
                x + 8,
                labelY + labelHeight * 0.72
            );

        });
    }

    // =========================
    // 認識結果の表示
    // =========================

    function updateDetectionInfo(predictions) {

        if (!predictions.length) {

            recognizedTreeName.textContent =
                "物体を認識していません";

            recognizedTreeDescription.textContent =
                "カメラに物体を映してください。";

            return;
        }

        // 最も認識精度の高い物体
        const bestPrediction =
            predictions.reduce((best, current) => {

                return current.score > best.score
                    ? current
                    : best;

            });

        const name =
            getJapaneseName(bestPrediction.class);

        const percentage =
            Math.round(bestPrediction.score * 100);

        recognizedTreeName.textContent =
            name;

        recognizedTreeDescription.textContent =
            `認識精度：約${percentage}%`;

        updateCameraStatus(
            `${predictions.length}個の物体を検出しています`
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
            "カメラに物体を映してください";

    }

    function stopCamera() {

        isDetecting = false;

        if (detectionFrameId !== null) {

            cancelAnimationFrame(
                detectionFrameId
            );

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
