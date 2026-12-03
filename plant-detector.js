"use strict";

/*
 * 植物分類モジュール
 *
 * MobileNet v2でカメラ映像全体を分類し、
 * ImageNetのラベルから植物の種類を推定する。
 *
 * 注意：
 * ・植物専用の物体検出モデルではない。
 * ・映像全体から植物の種類を推定する。
 * ・植物の位置を四角形で囲む機能ではない。
 * ・背景や撮影条件によって誤判定することがある。
 */

(() => {
    let model = null;
    let loadingPromise = null;

    const MOBILE_NET_URL =
        "https://cdn.jsdelivr.net/npm/@tensorflow-models/mobilenet@2.1.1/dist/mobilenet.min.js";

    const CATEGORY_RULES = [
        {
            category: "木",
            patterns: [
                /\btree\b/i,
                /\boak\b/i,
                /\bpine\b/i,
                /\bfir\b/i,
                /\bspruce\b/i,
                /\bmaple\b/i,
                /\bbirch\b/i,
                /\bbeech\b/i,
                /\belm\b/i,
                /\bwillow\b/i,
                /\bpalm\b/i,
                /\bcypress\b/i,
                /\bcedar\b/i,
                /\bsequoia\b/i,
                /\bbanyan\b/i,
                /\bchestnut tree\b/i,
                /\bpoplar\b/i,
                /\bsycamore\b/i,
                /\bjuniper\b/i,
                /\blarch\b/i,
                /\bhemlock\b/i,
                /\bconifer\b/i
            ]
        },
        {
            category: "花",
            patterns: [
                /\bflower\b/i,
                /\bdaisy\b/i,
                /\brose\b/i,
                /\btulip\b/i,
                /\bsunflower\b/i,
                /\borchid\b/i,
                /\blily\b/i,
                /\blotus\b/i,
                /\bhibiscus\b/i,
                /\bpoppy\b/i,
                /\bviolet\b/i,
                /\bmarigold\b/i,
                /\bdaffodil\b/i,
                /\bpetunia\b/i,
                /\bbouquet\b/i,
                /\bblossom\b/i,
                /lady.s slipper/i,
                /\banemone\b/i,
                /\bpansy\b/i,
                /\bcarnation\b/i,
                /\biris\b/i,
                /\bgeranium\b/i,
                /\bmagnolia\b/i
            ]
        },
        {
            category: "草",
            patterns: [
                /\bgrass\b/i,
                /\blawn\b/i,
                /\bmeadow\b/i,
                /\bhay\b/i,
                /\bturf\b/i,
                /\bsod\b/i,
                /\breed\b/i,
                /\bbamboo\b/i
            ]
        },
        {
            category: "低木",
            patterns: [
                /\bshrub\b/i,
                /\bbush\b/i,
                /\bhedge\b/i,
                /\btopiary\b/i
            ]
        },
        {
            category: "その他の植物",
            patterns: [
                /\bplant\b/i,
                /\bpotted plant\b/i,
                /\bhouseplant\b/i,
                /\bsucculent\b/i,
                /\bcactus\b/i,
                /\bfern\b/i,
                /\bmoss\b/i,
                /\bivy\b/i,
                /\baloe\b/i,
                /\bagave\b/i,
                /\bfoliage\b/i,
                /\bvegetable\b/i,
                /\bbroccoli\b/i,
                /\bcabbage\b/i,
                /\blettuce\b/i,
                /\bspinach\b/i
            ]
        }
    ];

    // =========================
    // MobileNetの読み込み
    // =========================

    function loadScript(url) {
        return new Promise((resolve, reject) => {
            const existing = Array.from(document.scripts)
                .find(script => script.src === url);

            if (existing) {
                if (existing.dataset.loaded === "true") {
                    resolve();
                    return;
                }

                existing.addEventListener(
                    "load",
                    resolve,
                    { once: true }
                );

                existing.addEventListener(
                    "error",
                    () => reject(
                        new Error("MobileNetライブラリを読み込めませんでした。")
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
                    new Error("MobileNetライブラリを読み込めませんでした。")
                );
            };

            document.head.appendChild(script);
        });
    }

    async function load() {
        if (model) {
            return model;
        }

        if (loadingPromise) {
            return loadingPromise;
        }

        loadingPromise = (async () => {
            if (!window.tf) {
                throw new Error(
                    "TensorFlow.jsが先に読み込まれていません。"
                );
            }

            if (!window.mobilenet) {
                await loadScript(MOBILE_NET_URL);
            }

            await window.tf.ready();

            // スマートフォンでの負荷を抑えるためalphaを0.5に設定
            model = await window.mobilenet.load({
                version: 2,
                alpha: 0.5
            });

            return model;
        })();

        try {
            return await loadingPromise;
        } catch (error) {
            loadingPromise = null;
            throw error;
        }
    }

    // =========================
    // 植物の種類を判定
    // =========================

    function findPlantCategory(predictions) {
        const MIN_PLANT_CONFIDENCE = 0.08;

        for (const prediction of predictions) {
            const label = prediction.className || "";

            if (
                prediction.probability <
                MIN_PLANT_CONFIDENCE
            ) {
                continue;
            }

            // 植物ではない「tree frog」を除外
            if (/\btree frog\b/i.test(label)) {
                continue;
            }

            for (const rule of CATEGORY_RULES) {
                const matched = rule.patterns.some(
                    pattern => pattern.test(label)
                );

                if (matched) {
                    return {
                        category: rule.category,
                        label: label,
                        probability: prediction.probability
                    };
                }
            }
        }

        return null;
    }

    // =========================
    // カメラ映像を分類
    // =========================

    async function classify(videoElement) {
        if (!model) {
            await load();
        }

        if (
            !videoElement ||
            !videoElement.videoWidth ||
            !videoElement.videoHeight
        ) {
            return null;
        }

        const predictions =
            await model.classify(videoElement, 5);

        const plantResult =
            findPlantCategory(predictions);

        if (!plantResult) {
            return {
                category: null,
                label: predictions[0]?.className || null,
                probability:
                    predictions[0]?.probability || 0,
                predictions: predictions
            };
        }

        return {
            ...plantResult,
            predictions: predictions
        };
    }

    // =========================
    // 外部から利用する機能
    // =========================

    window.PlantDetector = {
        load: load,
        classify: classify
    };

})();