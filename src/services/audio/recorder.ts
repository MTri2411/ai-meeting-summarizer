export interface MicDevice {
  deviceId: string;
  label: string;
}

/** Liệt kê các thiết bị thu âm. Nhãn chỉ hiện đầy đủ sau khi đã cấp quyền. */
export async function listMicrophones(): Promise<MicDevice[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices
    .filter((d) => d.kind === 'audioinput')
    .map((d, i) => ({
      deviceId: d.deviceId,
      label: d.label || `Micro ${i + 1}`,
    }));
}

function pickMimeType(): string {
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  for (const c of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c)) {
      return c;
    }
  }
  return '';
}

export class MeetingRecorder {
  private stream?: MediaStream;
  private recorder?: MediaRecorder;
  private chunks: Blob[] = [];
  private startTime = 0;
  private audioContext?: AudioContext;
  private sourceNode?: MediaStreamAudioSourceNode;
  private analyserNode?: AnalyserNode;
  mimeType = '';

  /** AnalyserNode để vẽ gợn sóng thời gian thực (chỉ có khi đang thu). */
  get analyser(): AnalyserNode | undefined {
    return this.analyserNode;
  }

  /** Bắt đầu thu; ném lỗi nếu quyền micro bị từ chối. */
  async start(deviceId?: string): Promise<void> {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: deviceId ? { deviceId: { exact: deviceId } } : true,
      });
    } catch (e: any) {
      if (e?.name === 'NotAllowedError' || e?.name === 'SecurityError') {
        throw new Error(
          'Quyền truy cập micro bị từ chối. Hãy cấp quyền micro cho trang trong cài đặt trình duyệt rồi thử lại.',
        );
      }
      if (e?.name === 'NotFoundError') {
        throw new Error('Không tìm thấy thiết bị thu âm. Hãy kết nối micro và thử lại.');
      }
      throw new Error('Không thể truy cập micro: ' + (e?.message ?? String(e)));
    }

    // Thiết lập analyser để trực quan hóa gợn sóng (source → analyser, không nối tới loa).
    try {
      const Ctx =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        this.audioContext = new Ctx();
        this.sourceNode = this.audioContext.createMediaStreamSource(this.stream);
        this.analyserNode = this.audioContext.createAnalyser();
        this.analyserNode.fftSize = 1024;
        this.analyserNode.smoothingTimeConstant = 0.8;
        this.sourceNode.connect(this.analyserNode);
      }
    } catch {
      /* Trình duyệt không hỗ trợ Web Audio — vẫn thu bình thường, chỉ không có gợn sóng. */
    }

    this.mimeType = pickMimeType();
    this.chunks = [];
    this.recorder = new MediaRecorder(
      this.stream,
      this.mimeType ? { mimeType: this.mimeType } : undefined,
    );
    this.recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) this.chunks.push(ev.data);
    };
    this.recorder.start(1000);
    this.startTime = Date.now();
  }

  get elapsedSec(): number {
    return this.startTime ? (Date.now() - this.startTime) / 1000 : 0;
  }

  /** Kết thúc và trả về Blob âm thanh. */
  stop(): Promise<Blob> {
    return new Promise((resolve, reject) => {
      if (!this.recorder) return reject(new Error('Chưa bắt đầu thu âm.'));
      this.recorder.onstop = () => {
        const type = this.mimeType || 'audio/webm';
        const blob = new Blob(this.chunks, { type });
        this.cleanup();
        resolve(blob);
      };
      try {
        this.recorder.stop();
      } catch (e) {
        reject(e);
      }
    });
  }

  cancel() {
    try {
      this.recorder?.stop();
    } catch {
      /* ignore */
    }
    this.cleanup();
  }

  private cleanup() {
    this.stream?.getTracks().forEach((t) => t.stop());
    try {
      this.sourceNode?.disconnect();
      this.analyserNode?.disconnect();
      void this.audioContext?.close();
    } catch {
      /* ignore */
    }
    this.stream = undefined;
    this.recorder = undefined;
    this.sourceNode = undefined;
    this.analyserNode = undefined;
    this.audioContext = undefined;
  }
}
