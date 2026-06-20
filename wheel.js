// Interactive Spinning Wheel Animation using HTML5 Canvas
const colors = [
  "#ff3e3e", "#243156", "#ff5d5d", "#1b233d", 
  "#ff7676", "#121829", "#ff9090", "#0a0f1d"
];

let currentRotation = 0;
let animationId = null;

export function drawWheel(projects) {
  const canvas = document.getElementById("wheel-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const size = canvas.width;
  const center = size / 2;
  const radius = center - 10;
  
  ctx.clearRect(0, 0, size, size);
  
  if (!projects || projects.length === 0) {
    // Draw empty placeholder slice
    ctx.beginPath();
    ctx.arc(center, center, radius, 0, 2 * Math.PI);
    ctx.fillStyle = "#1b233d";
    ctx.fill();
    ctx.strokeStyle = "#243156";
    ctx.lineWidth = 4;
    ctx.stroke();
    
    ctx.fillStyle = "#94a3b8";
    ctx.font = "bold 14px Outfit";
    ctx.textAlign = "center";
    ctx.fillText("No Projects Available", center, center);
    return;
  }

  const arcSize = (2 * Math.PI) / projects.length;
  
  projects.forEach((project, index) => {
    const angle = index * arcSize + currentRotation;
    
    // Draw Slice
    ctx.beginPath();
    ctx.moveTo(center, center);
    ctx.arc(center, center, radius, angle, angle + arcSize);
    ctx.fillStyle = colors[index % colors.length];
    ctx.fill();
    ctx.strokeStyle = "#243156";
    ctx.lineWidth = 2;
    ctx.stroke();
    
    // Text Label Rotation
    ctx.save();
    ctx.translate(center, center);
    ctx.rotate(angle + arcSize / 2);
    ctx.textAlign = "right";
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 11px Outfit";
    
    // Truncate name if too long for slice
    let label = project.name;
    if (label.length > 20) label = label.substring(0, 18) + "...";
    ctx.fillText(label, radius - 15, 4);
    ctx.restore();
  });
}

export function animateSpin(projects, targetProjectId, callback) {
  const canvas = document.getElementById("wheel-canvas");
  if (!canvas) return;
  
  const targetIndex = projects.findIndex(p => p.id === targetProjectId);
  if (targetIndex === -1) return;
  
  const numSlices = projects.length;
  const arcSize = (2 * Math.PI) / numSlices;
  
  // Calculate stop angle so pointer (top, 270 deg / -PI/2) points at target slice
  // Math.PI * 1.5 aligns with the top indicator
  const targetSliceAngle = (targetIndex * arcSize) + (arcSize / 2);
  const stopAngle = (1.5 * Math.PI) - targetSliceAngle;
  
  // Add multiple full spins (e.g. 5 rotations) for duration
  const totalRotationGoal = currentRotation + (2 * Math.PI * 5) + stopAngle;
  
  let speed = 0.3; // Initial angular speed
  const friction = 0.985; // Slow down factor
  let currentRot = currentRotation;
  
  function spinLoop() {
    if (speed < 0.002) {
      cancelAnimationFrame(animationId);
      currentRotation = totalRotationGoal % (2 * Math.PI);
      drawWheel(projects);
      if (callback) callback();
      return;
    }
    
    currentRot += speed;
    speed *= friction;
    currentRotation = currentRot;
    drawWheel(projects);
    animationId = requestAnimationFrame(spinLoop);
  }
  
  spinLoop();
}

window.wheelHelpers = {
  drawWheel,
  animateSpin
};
console.log("Spinning wheel utility loaded.");
