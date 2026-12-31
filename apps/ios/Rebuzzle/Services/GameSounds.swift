import AVFoundation

/// Short, original percussive effects. Ambient playback mixes with other audio
/// and observes the system silent switch. No category change until opt-in.
@MainActor final class GameSounds {
    enum Effect: String { case nudge, stamp, click }
    private var players: [Effect: AVAudioPlayer] = [:]
    private var chimes: [Double: AVAudioPlayer] = [:]

    func play(_ effect: Effect) {
        do {
            if players[effect] == nil {
                guard let url = Bundle.main.url(forResource: effect.rawValue, withExtension: "wav") else { return }
                try AVAudioSession.sharedInstance().setCategory(.ambient)
                players[effect] = try AVAudioPlayer(contentsOf: url)
            }
            guard let player = players[effect] else { return }
            player.currentTime = 0
            player.play()
        } catch {
            // An unavailable audio route never blocks a turn.
        }
    }

    /// The click effect played `rate` times as fast, and so higher. AVAudioPlayer's own rate keeps
    /// the pitch, so this raises the two sample rates in the file's header instead.
    func chime(rate: Double) {
        do {
            if chimes[rate] == nil {
                guard let url = Bundle.main.url(forResource: Effect.click.rawValue, withExtension: "wav") else { return }
                var data = try Data(contentsOf: url)
                for start in [24, 28] {
                    let field = start..<(start + 4)
                    let value = data[field].reversed().reduce(UInt32(0)) { $0 << 8 | UInt32($1) }
                    withUnsafeBytes(of: UInt32(Double(value) * rate).littleEndian) { data.replaceSubrange(field, with: $0) }
                }
                try AVAudioSession.sharedInstance().setCategory(.ambient)
                chimes[rate] = try AVAudioPlayer(data: data)
            }
            chimes[rate]?.currentTime = 0
            chimes[rate]?.play()
        } catch {
            // The moment is complete without sound.
        }
    }
}
