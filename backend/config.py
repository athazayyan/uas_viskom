"""
Configuration for Drinking Detection API
"""

class Config:
    # Model
    MODEL_PATH = '../runs/detect/drinking_detector/weights/best.pt'
    CONFIDENCE_THRESHOLD = 0.5
    
    # Detection Logic
    DISTANCE_THRESHOLD = 150  # pixels
    FRAME_THRESHOLD = 20      # frames untuk confirm "SUDAH_MINUM"
    
    # Classes dari training
    CLASSES = {
        0: 'face',
        1: 'mouth',
        2: 'bottle',
        3: 'cup'
    }
    
    # Camera
    CAMERA_INDEX = 0
    CAMERA_WIDTH = 640
    CAMERA_HEIGHT = 480
    
    # API
    API_HOST = '0.0.0.0'
    API_PORT = 5000
    API_DEBUG = False
    
    # CORS (allow extension)
    CORS_ORIGINS = ['*']  # Untuk development, production pakai specific origin

config = Config()