import SwiftUI
import SwiftData

struct BoxRow: View {
    let box: Box
    var body: some View {
        HStack(spacing: 12) {
            Thumb(data: box.photo)
            VStack(alignment: .leading, spacing: 4) {
                Text(box.name).font(.headline)
                Text("\(box.pieces) pezzi").font(.subheadline).foregroundStyle(.secondary)
            }
        }
    }
}

struct BoxListView: View {
    @Query(sort: \Box.code) private var boxes: [Box]
    @State private var adding = false

    var body: some View {
        NavigationStack {
            List {
                ForEach(boxes) { box in
                    NavigationLink { BoxDetailView(box: box) } label: { BoxRow(box: box) }
                }
                if boxes.isEmpty { Text("Tocca + per creare il primo contenitore.").foregroundStyle(.secondary) }
            }
            .navigationTitle("Contenitori")
            .toolbar {
                Button { adding = true } label: { Image(systemName: "plus.circle.fill").font(.title2) }
                    .accessibilityLabel("Nuovo contenitore")
            }
            .sheet(isPresented: $adding) { BoxFormView() }
        }
    }
}

struct BoxFormView: View {
    var box: Box? = nil
    @Environment(\.modelContext) private var context
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var zone = "Casa"
    @State private var spot = ""
    @State private var photo: Data?
    @State private var camera = false
    @State private var loaded = false

    var body: some View {
        NavigationStack {
            Form {
                TextField("Nome (es. contenitore viola)", text: $name)
                Picker("Luogo", selection: $zone) { ForEach(Box.zones, id: \.self) { Text($0) } }
                TextField("Posizione (es. scaffale B)", text: $spot)
                Section("Foto del contenitore") {
                    if photo != nil { Thumb(data: photo, size: 160) }
                    if UIImagePickerController.isSourceTypeAvailable(.camera) {
                        Button("Scatta foto", systemImage: "camera") { camera = true }
                    }
                }
            }
            .navigationTitle(box?.code ?? "Nuovo contenitore")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Annulla") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Salva", action: save).disabled(name.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
            .fullScreenCover(isPresented: $camera) {
                CameraPicker { photo = $0.resized().jpegData(compressionQuality: 0.85) }.ignoresSafeArea()
            }
            .onAppear {
                guard !loaded else { return }
                loaded = true
                if let box {
                    name = box.name
                    zone = box.zone
                    spot = box.spot
                    photo = box.photo
                }
            }
        }
    }

    private func save() {
        if let box {
            box.name = name
            box.zone = zone
            box.spot = spot
            box.photo = photo
        } else {
            context.insert(Box(code: Box.nextCode(), name: name, zone: zone, spot: spot, photo: photo))
        }
        dismiss()
    }
}

struct BoxDetailView: View {
    let box: Box
    @Environment(\.modelContext) private var context
    @Environment(\.dismiss) private var dismiss
    @Query(sort: \Item.name) private var items: [Item]
    @State private var adding = false
    @State private var editing = false

    var body: some View {
        let inside = items.filter { !$0.secret && $0.box == box }
        let others = items.filter { !$0.secret && $0.box != box }

        List {
            Section {
                if box.photo != nil { Thumb(data: box.photo, size: 200).frame(maxWidth: .infinity) }
                Text("\(box.code) · \(box.place)")
            }
            Section("Contenuto") {
                ForEach(inside) { item in
                    NavigationLink { ItemDetailView(item: item) } label: { ItemRow(item: item) }
                }
                if inside.isEmpty { Text("Ancora vuoto").foregroundStyle(.secondary) }
            }
            Section {
                Button("Nuovo oggetto qui", systemImage: "plus") { adding = true }
                if !others.isEmpty {
                    Menu {
                        ForEach(others) { item in Button(item.title) { item.box = box } }
                    } label: {
                        Label("Metti qui un oggetto già salvato", systemImage: "tray.and.arrow.down")
                    }
                }
                Button("Sposta o modifica contenitore", systemImage: "arrow.left.arrow.right") { editing = true }
                NavigationLink { LabelPreviewView(box: box) } label: {
                    Label("Anteprima etichetta", systemImage: "qrcode")
                }
                if box.items.isEmpty {
                    Button("Elimina contenitore", systemImage: "trash", role: .destructive) {
                        dismiss()
                        context.delete(box)
                    }
                }
            }
        }
        .navigationTitle(box.name)
        .sheet(isPresented: $adding) { ItemFormView(initialBox: box) }
        .sheet(isPresented: $editing) { BoxFormView(box: box) }
    }
}
