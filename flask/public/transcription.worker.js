let recognizer = null;
self.onmessage = async (event) => {
  try {
    if (!recognizer) {
      const modulePath = "/vendor/transformers.web.min.js";
      const { pipeline, env } = await import(modulePath);
      env.allowLocalModels = false;
      env.backends.onnx.wasm.numThreads = 1;
      env.backends.onnx.wasm.wasmPaths =
        "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.0-dev.20260914-8d85527a0/dist/";
      recognizer = pipeline(
        "automatic-speech-recognition",
        "onnx-community/whisper-tiny.en",
        {
          dtype: "q8",
          device: "wasm",
          progress_callback: (progress) =>
            self.postMessage({ type: "progress", progress }),
        },
      );
    }
    const model = await recognizer;
    const result = await model(event.data.audio, {
      return_timestamps: true,
      chunk_length_s: 30,
      stride_length_s: 5,
    });
    self.postMessage({ type: "result", result });
  } catch (error) {
    self.postMessage({
      type: "error",
      message: error instanceof Error ? error.message : "Transcription failed",
    });
  }
};
