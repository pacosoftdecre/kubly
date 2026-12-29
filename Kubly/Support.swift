import SwiftUI
import Vision
import CoreImage.CIFilterBuiltins

extension UIImage {
    /// Raddrizza e ridimensiona la foto.
    func resized(max side: CGFloat = 1400) -> UIImage {
        let k = min(1, side / Swift.max(size.width, size.height))
        let target = CGSize(width: size.width * k, height: size.height * k)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        return UIGraphicsImageRenderer(size: target, format: format).image { ctx in
            UIColor.white.setFill()
            ctx.fill(CGRect(origin: .zero, size: target))
            draw(in: CGRect(origin: .zero, size: target))
        }
    }
}

/// Estrae il soggetto dalla foto (come in Foto di iPhone). nil se non riesce.
func liftSubject(_ image: UIImage) -> UIImage? {
    guard let cg = image.cgImage else { return nil }
    let request = VNGenerateForegroundInstanceMaskRequest()
    let handler = VNImageRequestHandler(cgImage: cg)
    do {
        try handler.perform([request])
        guard let result = request.results?.first else { return nil }
        let buffer = try result.generateMaskedImage(ofInstances: result.allInstances,
                                                    from: handler,
                                                    croppedToInstancesExtent: true)
        let ci = CIImage(cvPixelBuffer: buffer)
        guard let out = CIContext().createCGImage(ci, from: ci.extent) else { return nil }
        return UIImage(cgImage: out).resized()
    } catch {
        return nil
    }
}

struct CameraPicker: UIViewControllerRepresentable {
    var onPick: (UIImage) -> Void
    @Environment(\.dismiss) private var dismiss

    func makeUIViewController(context: Context) -> UIImagePickerController {
        let picker = UIImagePickerController()
        picker.sourceType = .camera
        picker.delegate = context.coordinator
        return picker
    }
    func updateUIViewController(_ controller: UIImagePickerController, context: Context) {}
    func makeCoordinator() -> Coordinator { Coordinator(self) }

    final class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        let parent: CameraPicker
        init(_ parent: CameraPicker) { self.parent = parent }
        func imagePickerController(_ picker: UIImagePickerController,
                                   didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
            if let image = info[.originalImage] as? UIImage { parent.onPick(image) }
            parent.dismiss()
        }
        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { parent.dismiss() }
    }
}

struct Thumb: View {
    let data: Data?
    var size: CGFloat = 64
    var body: some View {
        Group {
            if let data, let image = UIImage(data: data) {
                Image(uiImage: image).resizable().scaledToFill()
            } else {
                Image(systemName: "shippingbox").font(.title2).foregroundStyle(.indigo)
            }
        }
        .frame(width: size, height: size)
        .background(Color.indigo.opacity(0.1))
        .clipShape(RoundedRectangle(cornerRadius: 12))
    }
}

struct ItemRow: View {
    let item: Item
    var body: some View {
        HStack(spacing: 12) {
            Thumb(data: item.photo)
            VStack(alignment: .leading, spacing: 4) {
                Text(item.title).font(.headline)
                Text(item.details.isEmpty ? "Nessuna descrizione" : item.details)
                    .font(.subheadline).foregroundStyle(.secondary).lineLimit(2)
            }
        }
    }
}

/// Etichetta con QR, codice e nome del contenitore.
func makeLabel(code: String, name: String) -> UIImage {
    let filter = CIFilter.qrCodeGenerator()
    filter.message = Data("kubly://\(code)".utf8)
    let qr = filter.outputImage!.transformed(by: CGAffineTransform(scaleX: 16, y: 16))
    let qrImage = UIImage(cgImage: CIContext().createCGImage(qr, from: qr.extent)!)
    let size = CGSize(width: 600, height: 760)
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    return UIGraphicsImageRenderer(size: size, format: format).image { ctx in
        UIColor.white.setFill()
        ctx.fill(CGRect(origin: .zero, size: size))
        ctx.cgContext.interpolationQuality = .none
        qrImage.draw(in: CGRect(x: 70, y: 40, width: 460, height: 460))
        let center = NSMutableParagraphStyle()
        center.alignment = .center
        center.lineBreakMode = .byTruncatingTail
        (code as NSString).draw(in: CGRect(x: 20, y: 540, width: 560, height: 100), withAttributes: [
            .font: UIFont.monospacedSystemFont(ofSize: 76, weight: .bold),
            .foregroundColor: UIColor.black, .paragraphStyle: center])
        (name as NSString).draw(in: CGRect(x: 20, y: 660, width: 560, height: 60), withAttributes: [
            .font: UIFont.systemFont(ofSize: 40),
            .foregroundColor: UIColor.black, .paragraphStyle: center])
    }
}
