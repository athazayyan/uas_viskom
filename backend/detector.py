"""
Drinking Detection Logic using Custom YOLO Model
"""

import cv2
import numpy as np
from ultralytics import YOLO
from datetime import datetime
from config import config

class DrinkingDetector:
    def __init__(self):
        print("Loading custom YOLO model...")
        self.model = YOLO(config.MODEL_PATH)
        print(f"✅ Model loaded from {config.MODEL_PATH}")
        
        # State tracking
        self.frame_counter = 0
        self.last_status = "BELUM_MINUM"
        
    def calculate_distance(self, point1, point2):
        """Calculate Euclidean distance"""
        return np.sqrt((point1[0] - point2[0])**2 + (point1[1] - point2[1])**2)
    
    def get_object_center(self, box):
        """Get center point of bounding box"""
        x1, y1, x2, y2 = box
        return ((x1 + x2) // 2, (y1 + y2) // 2)
    
    def process_detections(self, results):
        """
        Process YOLO results and extract objects
        Returns: dict with face, mouth, bottle/cup positions
        """
        detections = {
            'face': None,
            'mouth': None,
            'bottle': None,
            'cup': None
        }
        
        for result in results:
            for box in result.boxes:
                cls_id = int(box.cls[0])
                conf = float(box.conf[0])
                
                if conf < config.CONFIDENCE_THRESHOLD:
                    continue
                
                # Get coordinates
                x1, y1, x2, y2 = map(int, box.xyxy[0])
                center = self.get_object_center((x1, y1, x2, y2))
                
                obj_data = {
                    'bbox': (x1, y1, x2, y2),
                    'center': center,
                    'confidence': conf
                }
                
                # Map to class name
                class_name = config.CLASSES[cls_id]
                
                # Store detection (overwrite if multiple, keep highest conf)
                if detections[class_name] is None or conf > detections[class_name]['confidence']:
                    detections[class_name] = obj_data
        
        return detections
    
    def check_drinking(self, detections, frame_shape):
        """
        Determine if person is drinking based on detections
        
        Logic:
        1. Face + Mouth detected
        2. Bottle or Cup detected
        3. Distance between mouth and bottle/cup < threshold
        4. Bottle/cup in upper area of frame
        
        Returns: (is_drinking, distance, drink_object)
        """
        mouth = detections['mouth']
        bottle = detections['bottle']
        cup = detections['cup']
        
        # Choose bottle or cup (whichever is detected)
        drink_obj = bottle if bottle else cup
        
        if not mouth or not drink_obj:
            return False, None, None
        
        # Calculate distance
        distance = self.calculate_distance(mouth['center'], drink_obj['center'])
        
        # Check if in upper area (near face)
        h = frame_shape[0]
        if drink_obj['center'][1] > h * 0.5:  # Below middle of frame
            return False, distance, None
        
        # Check distance threshold
        if distance < config.DISTANCE_THRESHOLD:
            drink_type = 'bottle' if bottle else 'cup'
            return True, distance, drink_type
        
        return False, distance, None
    
    def process_frame(self, frame):
        """
        Main processing function
        Returns: detection_data dict
        """
        # Run YOLO inference
        results = self.model(frame, conf=config.CONFIDENCE_THRESHOLD, verbose=False)
        
        # Extract detections
        detections = self.process_detections(results)
        
        # Check drinking condition
        is_drinking, distance, drink_type = self.check_drinking(detections, frame.shape)
        
        # Update frame counter
        if is_drinking:
            self.frame_counter += 1
        else:
            self.frame_counter = 0
        
        # Determine status
        if self.frame_counter >= config.FRAME_THRESHOLD:
            status = "SUDAH_MINUM"
        else:
            status = "BELUM_MINUM"
        
        self.last_status = status
        
        # Calculate confidence
        confidence = min(self.frame_counter / config.FRAME_THRESHOLD, 1.0)
        
        # Compile data
        detection_data = {
            'status': status,
            'confidence': round(confidence, 2),
            'frame_counter': self.frame_counter,
            'threshold': config.FRAME_THRESHOLD,
            'detections': {
                'face': detections['face'] is not None,
                'mouth': detections['mouth'] is not None,
                'bottle': detections['bottle'] is not None,
                'cup': detections['cup'] is not None
            },
            'distance': round(distance, 1) if distance else None,
            'drink_type': drink_type,
            'timestamp': datetime.now().isoformat()
        }
        
        return detection_data