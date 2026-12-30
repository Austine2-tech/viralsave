export default function handler(req, res) {
  return res.status(200).json({
    success: true,
    message: "ViralSave backend is running!",
    timestamp: new Date().toISOString(),
  });
}
