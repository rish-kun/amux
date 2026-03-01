use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use rand::Rng;
use std::collections::HashSet;
use std::sync::Mutex;

/// Manages authentication tokens for WebSocket connections.
pub struct TokenManager {
    valid_tokens: Mutex<HashSet<String>>,
}

impl TokenManager {
    pub fn new() -> Self {
        Self {
            valid_tokens: Mutex::new(HashSet::new()),
        }
    }

    /// Generate a new authentication token.
    pub fn generate_token(&self) -> String {
        let mut rng = rand::thread_rng();
        let bytes: [u8; 32] = rng.gen();
        let token = URL_SAFE_NO_PAD.encode(bytes);
        self.valid_tokens.lock().unwrap().insert(token.clone());
        token
    }

    /// Validate a token.
    pub fn validate(&self, token: &str) -> bool {
        self.valid_tokens.lock().unwrap().contains(token)
    }

    /// Revoke a token.
    pub fn revoke(&self, token: &str) {
        self.valid_tokens.lock().unwrap().remove(token);
    }

    /// Revoke all tokens.
    pub fn revoke_all(&self) {
        self.valid_tokens.lock().unwrap().clear();
    }

    /// Get the count of valid tokens.
    pub fn token_count(&self) -> usize {
        self.valid_tokens.lock().unwrap().len()
    }
}

impl Default for TokenManager {
    fn default() -> Self {
        Self::new()
    }
}
