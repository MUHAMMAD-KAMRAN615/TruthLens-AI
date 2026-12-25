import base64
import cv2
import numpy as np
import torch


def _to_base64_jpeg(rgb_or_bgr: np.ndarray, is_rgb: bool = True, quality: int = 85) -> str:
    img = cv2.cvtColor(rgb_or_bgr, cv2.COLOR_RGB2BGR) if is_rgb else rgb_or_bgr
    ok, buf = cv2.imencode(".jpg", img, [int(cv2.IMWRITE_JPEG_QUALITY), quality])
    if not ok:
        return ""
    return "data:image/jpeg;base64," + base64.b64encode(buf.tobytes()).decode("utf-8")


def _cam_to_heatmap_rgb(cam: np.ndarray, out_w: int, out_h: int) -> np.ndarray:
    """Resize a [0, 1] 2D CAM map and colorize it with JET (returned as RGB)."""
    cam = np.clip(cam, 0.0, 1.0)
    cam_resized = cv2.resize(cam, (out_w, out_h), interpolation=cv2.INTER_CUBIC)
    cam_uint8 = np.uint8(255 * np.clip(cam_resized, 0.0, 1.0))
    heatmap_bgr = cv2.applyColorMap(cam_uint8, cv2.COLORMAP_JET)
    return cv2.cvtColor(heatmap_bgr, cv2.COLOR_BGR2RGB)


def generate_efficientnet_gradcam(
    model: torch.nn.Module,
    input_tensor: torch.Tensor,
    face_rgb: np.ndarray,
    alpha: float = 0.45,
) -> dict:
    """
    Standard Grad-CAM on EfficientNet-B0's final conv layer (conv_head).
    Expects input_tensor shape (1, 3, 224, 224) with gradients enabled.
    """
    activations = []
    gradients = []

    target_layer = getattr(model, "conv_head", None)
    if target_layer is None:
        target_layer = model.blocks[-1]

    def fwd_hook(_, __, output):
        activations.append(output.detach())

    def bwd_hook(_, __, grad_output):
        gradients.append(grad_output[0].detach())

    h_fwd = target_layer.register_forward_hook(fwd_hook)
    h_bwd = target_layer.register_full_backward_hook(bwd_hook)

    try:
        model.zero_grad(set_to_none=True)
        with torch.enable_grad():
            x = input_tensor.detach().clone().requires_grad_(True)
            logit = model(x).squeeze()
            logit.backward()

        act = activations[0][0]   # (C, H, W)
        grad = gradients[0][0]    # (C, H, W)
        weights = grad.mean(dim=(1, 2), keepdim=True)
        cam = torch.relu((weights * act).sum(dim=0)).cpu().numpy()
        if cam.max() > 0:
            cam = cam / cam.max()
    finally:
        h_fwd.remove()
        h_bwd.remove()

    h, w = face_rgb.shape[:2]
    heatmap_rgb = _cam_to_heatmap_rgb(cam, w, h)
    overlay_rgb = np.uint8(np.clip((1.0 - alpha) * face_rgb + alpha * heatmap_rgb, 0, 255))

    return {
        "original_image": _to_base64_jpeg(face_rgb, is_rgb=True),
        "heatmap_image": _to_base64_jpeg(heatmap_rgb, is_rgb=True),
        "overlay_image": _to_base64_jpeg(overlay_rgb, is_rgb=True),
    }


def generate_clip_vit_gradcam(
    clip_model: torch.nn.Module,
    pixel_values: torch.Tensor,
    frame_rgb: np.ndarray,
    grid_size: int = 7,
    alpha: float = 0.45,
) -> dict:
    """
    ViT-compatible Grad-CAM on layer_norm1 of the last encoder block.
    For CLIP ViT-B/32 (224x224, patch=32), drops [CLS] token and reshapes 49 tokens -> (7, 7).
    """
    activations = []
    gradients = []

    vision_root = getattr(clip_model.vision, "vision_model", clip_model.vision)
    target_layer = vision_root.encoder.layers[-1].layer_norm1

    def fwd_hook(_, __, output):
        activations.append(output.detach())

    def bwd_hook(_, __, grad_output):
        gradients.append(grad_output[0].detach())

    h_fwd = target_layer.register_forward_hook(fwd_hook)
    h_bwd = target_layer.register_full_backward_hook(bwd_hook)

    try:
        clip_model.zero_grad(set_to_none=True)
        with torch.enable_grad():
            x = pixel_values.detach().clone().requires_grad_(True)
            logit = clip_model(x).squeeze()
            logit.backward()

        # Shape: (1, 1 + grid*grid, hidden_dim) -> drop [CLS] token at index 0
        act = activations[0][0, 1:, :]
        grad = gradients[0][0, 1:, :]

        act = act.reshape(grid_size, grid_size, -1)
        grad = grad.reshape(grid_size, grid_size, -1)

        weights = grad.mean(dim=(0, 1), keepdim=True)
        cam = torch.relu((weights * act).sum(dim=-1)).cpu().numpy()
        if cam.max() > 0:
            cam = cam / cam.max()
    finally:
        h_fwd.remove()
        h_bwd.remove()

    h, w = frame_rgb.shape[:2]
    heatmap_rgb = _cam_to_heatmap_rgb(cam, w, h)
    overlay_rgb = np.uint8(np.clip((1.0 - alpha) * frame_rgb + alpha * heatmap_rgb, 0, 255))

    return {
        "original_image": _to_base64_jpeg(frame_rgb, is_rgb=True),
        "heatmap_image": _to_base64_jpeg(heatmap_rgb, is_rgb=True),
        "overlay_image": _to_base64_jpeg(overlay_rgb, is_rgb=True),
    }