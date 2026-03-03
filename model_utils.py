import torch
import torch.nn as nn
import torchvision.transforms as transforms
from torchvision import models
import cv2
import numpy as np
from PIL import Image
import os

MODEL_PATH = 'best_model.pth'
CLASS_NAMES = ['Overripe', 'Ripe', 'Rotten', 'Unripe']
DEVICE = torch.device("cuda" if torch.cuda.is_available() else "cpu")

# Load model ONCE
model = models.resnet18(weights=None)
model.fc = nn.Linear(model.fc.in_features, 4)
model.load_state_dict(torch.load(MODEL_PATH, map_location=DEVICE))
model.to(DEVICE)
model.eval()

transform = transforms.Compose([
    transforms.Resize((224, 224)),
    transforms.ToTensor(),
    transforms.Normalize(
        mean=[0.485, 0.456, 0.406],
        std=[0.229, 0.224, 0.225]
    )
])

def predict_banana_pil(pil_img):
    # Noise reduction
    img_np = np.array(pil_img)
    img_blur = cv2.GaussianBlur(img_np, (3, 3), 0)
    pil_img = Image.fromarray(img_blur)

    img_tensor = transform(pil_img).unsqueeze(0).to(DEVICE)

    with torch.no_grad():
        outputs = model(img_tensor)
        probs = torch.softmax(outputs[0], dim=0)

    conf, idx = torch.max(probs, 0)
    return CLASS_NAMES[idx.item()], conf.item(), probs.cpu().numpy()
