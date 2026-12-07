// What the Mac is playing, as raw sound for the beat sync (bridge/sysaudio.mjs).
//
// ScreenCaptureKit with audio capture (macOS 13+): everything the Mac sends to its speakers, whatever app
// plays it. Mono 32-bit float PCM at 48 kHz goes to stdout and nowhere else; it is never recorded and never
// played back. Status lines go to stderr, one per line: "STATUS running", "STATUS denied", "STATUS error <why>".
// Exits when stdin closes (the bridge went away) or when the system stops the capture.
//
//   swiftc -O -swift-version 5 sysaudio.swift -o sysaudio

import AVFoundation
import CoreGraphics
import CoreMedia
import Foundation
import ScreenCaptureKit

func say(_ line: String) {
    FileHandle.standardError.write(Data((line + "\n").utf8))
}

func fail(_ status: String, _ code: Int32) -> Never {
    say(status)
    exit(code)
}

final class Tap: NSObject, SCStreamOutput, SCStreamDelegate {
    func stream(_ stream: SCStream, didOutputSampleBuffer sb: CMSampleBuffer, of type: SCStreamOutputType) {
        guard type == .audio, sb.isValid, let fmt = CMSampleBufferGetFormatDescription(sb),
              let asbd = CMAudioFormatDescriptionGetStreamBasicDescription(fmt)?.pointee else { return }
        let frames = CMSampleBufferGetNumSamples(sb)
        if frames == 0 { return }
        var size = 0
        CMSampleBufferGetAudioBufferListWithRetainedBlockBuffer(
            sb, bufferListSizeNeededOut: &size, bufferListOut: nil, bufferListSize: 0,
            blockBufferAllocator: nil, blockBufferMemoryAllocator: nil, flags: 0, blockBufferOut: nil)
        let raw = UnsafeMutableRawPointer.allocate(byteCount: size, alignment: 16)
        defer { raw.deallocate() }
        let abl = raw.bindMemory(to: AudioBufferList.self, capacity: 1)
        var block: CMBlockBuffer?
        let status = CMSampleBufferGetAudioBufferListWithRetainedBlockBuffer(
            sb, bufferListSizeNeededOut: nil, bufferListOut: abl, bufferListSize: size,
            blockBufferAllocator: nil, blockBufferMemoryAllocator: nil,
            flags: kCMSampleBufferFlag_AudioBufferList_Assure16ByteAlignment, blockBufferOut: &block)
        if status != noErr { return }
        let list = UnsafeMutableAudioBufferListPointer(abl)
        let planar = (asbd.mFormatFlags & kAudioFormatFlagIsNonInterleaved) != 0
        let channels = max(1, Int(asbd.mChannelsPerFrame))
        var mono = [Float](repeating: 0, count: frames)
        if planar {
            for buf in list {
                guard let p = buf.mData?.assumingMemoryBound(to: Float.self) else { continue }
                let n = min(frames, Int(buf.mDataByteSize) / MemoryLayout<Float>.size)
                for i in 0..<n { mono[i] += p[i] }
            }
        } else if let p = list.first?.mData?.assumingMemoryBound(to: Float.self) {
            let n = min(frames, Int(list.first!.mDataByteSize) / MemoryLayout<Float>.size / channels)
            for i in 0..<n { for c in 0..<channels { mono[i] += p[i * channels + c] } }
        }
        let scale = 1 / Float(channels)
        for i in 0..<frames { mono[i] *= scale }
        mono.withUnsafeBytes { FileHandle.standardOutput.write(Data($0)) }
    }

    func stream(_ stream: SCStream, didStopWithError error: Error) {
        fail("STATUS error the capture stopped: \(error.localizedDescription)", 4)
    }
}

// The bridge holds our stdin; when it closes, so do we.
DispatchQueue.global().async {
    while !FileHandle.standardInput.availableData.isEmpty {}
    exit(0)
}

let tap = Tap()
var stream: SCStream?

Task {
    if !CGPreflightScreenCaptureAccess() { _ = CGRequestScreenCaptureAccess() }
    do {
        let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: false)
        guard let display = content.displays.first else { fail("STATUS error no display to attach the capture to", 4) }
        let cfg = SCStreamConfiguration()
        cfg.capturesAudio = true
        cfg.excludesCurrentProcessAudio = true
        cfg.sampleRate = 48000
        cfg.channelCount = 2
        // The picture is not wanted: the smallest and slowest one the system allows.
        cfg.width = 2
        cfg.height = 2
        cfg.minimumFrameInterval = CMTime(value: 1, timescale: 1)
        let s = SCStream(filter: SCContentFilter(display: display, excludingApplications: [], exceptingWindows: []), configuration: cfg, delegate: tap)
        let q = DispatchQueue(label: "sysaudio.samples")
        try s.addStreamOutput(tap, type: .audio, sampleHandlerQueue: q)
        try s.addStreamOutput(tap, type: .screen, sampleHandlerQueue: q)
        try await s.startCapture()
        stream = s
        say("STATUS running")
    } catch {
        let e = error as NSError
        // -3801: the user has not allowed (or has declined) screen and system audio recording.
        if e.domain == SCStreamErrorDomain && e.code == -3801 { fail("STATUS denied", 3) }
        if !CGPreflightScreenCaptureAccess() { fail("STATUS denied", 3) }
        fail("STATUS error \(e.localizedDescription)", 4)
    }
}

dispatchMain()
