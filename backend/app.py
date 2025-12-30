"""
Flask API for Drinking Detection
"""

from flask import Flask, jsonify
from flask_cors import CORS
import cv2
import threading
from detector import DrinkingDetector
from config import config
from datetime import datetime

app = Flask(__name__)
CORS(app, origins=config.CORS_ORIGINS)

# Global state
drinking_status = {
    "status": "BELUM_MINUM",
    "confidence": 0.0,
    "last_detected": None,
    "frame_counter": 0,
    "detections": {},
    "uptime_seconds": 0,
    "is_running": False
}

class DetectionService:
    def __init__(self):
        self.detector = DrinkingDetector()
        self.cap = None
        self.running = False
        self.start_time = datetime.now()
        
    def start(self):
        """Start detection service"""
        if self.running:
            return
        
        self.cap = cv2.VideoCapture(config.CAMERA_INDEX)
        self.cap.set(cv2.CAP_PROP_FRAME_WIDTH, config.CAMERA_WIDTH)
        self.cap.set(cv2.CAP_PROP_FRAME_HEIGHT, config.CAMERA_HEIGHT)
        self.running = True
        
        print("🚀 Detection service started")
        
    def stop(self):
        """Stop detection service"""
        self.running = False
        if self.cap:
            self.cap.release()
        cv2.destroyAllWindows()
        print("⏹️ Detection service stopped")
    
    def run(self):
        """Main detection loop"""
        global drinking_status
        
        self.start()
        
        while self.running:
            ret, frame = self.cap.read()
            if not ret:
                continue
            
            # Process frame
            detection_data = self.detector.process_frame(frame)
            
            # Update global status
            drinking_status.update({
                "status": detection_data['status'],
                "confidence": detection_data['confidence'],
                "last_detected": detection_data['timestamp'],
                "frame_counter": detection_data['frame_counter'],
                "detections": detection_data['detections'],
                "distance": detection_data['distance'],
                "drink_type": detection_data['drink_type'],
                "uptime_seconds": int((datetime.now() - self.start_time).total_seconds()),
                "is_running": True
            })

# Create service instance
detection_service = DetectionService()

# ==================== API ENDPOINTS ====================

@app.route('/status', methods=['GET'])
def get_status():
    """Get current drinking status"""
    return jsonify(drinking_status)

@app.route('/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({
        "status": "OK",
        "service_running": detection_service.running,
        "uptime_seconds": drinking_status['uptime_seconds'],
        "timestamp": datetime.now().isoformat()
    })

@app.route('/config', methods=['GET'])
def get_config():
    """Get current configuration"""
    return jsonify({
        "distance_threshold": config.DISTANCE_THRESHOLD,
        "frame_threshold": config.FRAME_THRESHOLD,
        "confidence_threshold": config.CONFIDENCE_THRESHOLD,
        "model_path": config.MODEL_PATH
    })

@app.route('/start', methods=['POST'])
def start_detection():
    """Start detection service"""
    if not detection_service.running:
        threading.Thread(target=detection_service.run, daemon=True).start()
        return jsonify({"message": "Detection started", "status": "success"})
    return jsonify({"message": "Already running", "status": "info"})

@app.route('/stop', methods=['POST'])
def stop_detection():
    """Stop detection service"""
    detection_service.stop()
    return jsonify({"message": "Detection stopped", "status": "success"})

# ==================== MAIN ====================

if __name__ == '__main__':
    print("\n" + "="*60)
    print("🚀 DRINKING REMINDER API")
    print("="*60)
    print(f"API Endpoint: http://{config.API_HOST}:{config.API_PORT}")
    print("Endpoints:")
    print("  GET  /status  - Get drinking status")
    print("  GET  /health  - Health check")
    print("  GET  /config  - Get configuration")
    print("  POST /start   - Start detection")
    print("  POST /stop    - Stop detection")
    print("="*60)
    
    # Auto-start detection
    threading.Thread(target=detection_service.run, daemon=True).start()
    
    # Start Flask
    app.run(
        host=config.API_HOST,
        port=config.API_PORT,
        debug=config.API_DEBUG
    )