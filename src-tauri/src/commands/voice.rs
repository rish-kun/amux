use tauri::State;

use crate::voice::{VoiceError, VoiceService, VoiceServiceStatus};

use super::CommandError;

impl From<VoiceError> for CommandError {
    fn from(e: VoiceError) -> Self {
        Self {
            message: e.to_string(),
            code: "VOICE_ERROR".to_string(),
        }
    }
}

#[tauri::command]
pub async fn start_voice_service(voice: State<'_, VoiceService>) -> Result<(), CommandError> {
    voice.start().await?;
    Ok(())
}

#[tauri::command]
pub async fn stop_voice_service(voice: State<'_, VoiceService>) -> Result<(), CommandError> {
    voice.stop().await?;
    Ok(())
}

#[tauri::command]
pub async fn voice_service_status(
    voice: State<'_, VoiceService>,
) -> Result<VoiceServiceStatus, CommandError> {
    Ok(voice.get_status().await)
}
