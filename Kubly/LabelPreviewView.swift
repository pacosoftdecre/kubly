import SwiftUI

/// Anteprima dell'etichetta: si guarda e si corregge prima di stampare o condividere.
struct LabelPreviewView: View {
    let box: Box
    @Environment(\.dismiss) private var dismiss
    @State private var text: String

    init(box: Box) {
        self.box = box
        _text = State(initialValue: box.name)
    }

    var body: some View {
        // Si ridisegna a ogni lettera: quello che si vede è quello che esce.
        let label = Image(uiImage: makeLabel(code: box.code, name: text))

        Form {
            Section {
                label.resizable().scaledToFit()
                    .frame(maxWidth: .infinity, maxHeight: 360)
                    .border(.quaternary)
                    .accessibilityLabel("Etichetta \(box.code), \(text)")
            }
            Section("Testo sull'etichetta") {
                TextField("Nome", text: $text)
            }
            Section {
                ShareLink(item: label, preview: SharePreview("Etichetta \(box.code)", image: label)) {
                    Label("Stampa o condividi", systemImage: "printer")
                }
                Button("Ho finito") { dismiss() }
            }
        }
        .navigationTitle("Etichetta \(box.code)")
    }
}
