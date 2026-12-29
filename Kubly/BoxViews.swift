import SwiftUI
import SwiftData

struct BoxRow: View {
    let box: Box
    var body: some View {
        HStack(spacing: 12) {
            Thumb(data: box.photo)
            VStack(alignment: .leading, spacing: 4) {
                Text(box.name).font(.headline)
                Text("\(box.kind) · \(box.pieces) pezzi").font(.subheadline).foregroundStyle(.secondary)
            }
        }
    }
}

struct BoxListView: View {
    @Query(sort: \Box.name) private var boxes: [Box]
    @State private var adding = false

    var body: some View {
        NavigationStack {
            List {
                ForEach(boxes.filter { $0.parent == nil }) { box in
                    NavigationLink { BoxDetailView(box: box) } label: { BoxRow(box: box) }
                }
                if boxes.isEmpty { Text("Tocca + per creare la prima stanza.").foregroundStyle(.secondary) }
            }
            .navigationTitle("Luoghi")
            .toolbar {
                Button { adding = true } label: { Image(systemName: "plus.circle.fill").font(.title2) }
                    .accessibilityLabel("Nuovo luogo")
            }
            .sheet(isPresented: $adding) { BoxFormView() }
        }
    }
}

struct BoxFormView: View {
    var box: Box? = nil
    var initialParent: Box? = nil
    @Query(sort: \Box.name) private var boxes: [Box]
    @Environment(\.modelContext) private var context
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var zone = "Casa"
    @State private var kind = "Stanza"
    @State private var parent: Box?
    @State private var photo: Data?
    @State private var camera = false
    @State private var loaded = false

    var body: some View {
        NavigationStack {
            Form {
                TextField("Nome (es. armadio camera)", text: $name)
                Picker("Tipo", selection: $kind) { ForEach(Box.kinds, id: \.self) { Text($0) } }
                Picker("Si trova in", selection: $parent) {
                    Text("Nessun altro luogo").tag(nil as Box?)
                    // Un luogo non può finire dentro se stesso.
                    ForEach(boxes.filter { other in box.map { !other.chain.contains($0) } ?? true }) { other in
                        Text(other.place).tag(other as Box?)
                    }
                }
                if parent == nil {
                    Picker("Edificio", selection: $zone) { ForEach(Box.zones, id: \.self) { Text($0) } }
                }
                Section("Foto") {
                    if photo != nil { Thumb(data: photo, size: 160) }
                    if UIImagePickerController.isSourceTypeAvailable(.camera) {
                        Button("Scatta foto", systemImage: "camera") { camera = true }
                    }
                }
            }
            .navigationTitle(box?.code ?? "Nuovo luogo")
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
                    kind = box.kind
                    parent = box.parent
                    photo = box.photo
                } else if let initialParent {
                    parent = initialParent
                    kind = "Scatola"
                }
            }
        }
    }

    private func save() {
        if let box {
            box.name = name
            box.zone = zone
            box.kind = kind
            box.parent = parent
            box.photo = photo
        } else {
            let new = Box(code: Box.nextCode(), name: name, zone: zone, kind: kind, photo: photo)
            context.insert(new)
            new.parent = parent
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
    @State private var addingPlace = false

    var body: some View {
        let inside = items.filter { !$0.secret && $0.box == box }
        let others = items.filter { !$0.secret && $0.box != box }

        List {
            Section {
                if box.photo != nil { Thumb(data: box.photo, size: 200).frame(maxWidth: .infinity) }
                Text("\(box.code) · \(box.place)")
            }
            if !box.children.isEmpty {
                Section("Dentro ci sono") {
                    ForEach(box.children.sorted { $0.name < $1.name }) { child in
                        NavigationLink { BoxDetailView(box: child) } label: { BoxRow(box: child) }
                    }
                }
            }
            Section("Contenuto") {
                ForEach(inside) { item in
                    NavigationLink { ItemDetailView(item: item) } label: { ItemRow(item: item) }
                }
                if inside.isEmpty { Text("Ancora vuoto").foregroundStyle(.secondary) }
            }
            Section {
                Button("Nuovi oggetti qui", systemImage: "plus") { adding = true }
                Button("Nuovo luogo qui dentro", systemImage: "square.stack.3d.up") { addingPlace = true }
                if !others.isEmpty {
                    Menu {
                        ForEach(others) { item in Button(item.title) { item.box = box } }
                    } label: {
                        Label("Metti qui un oggetto già salvato", systemImage: "tray.and.arrow.down")
                    }
                }
                Button("Sposta o modifica", systemImage: "arrow.left.arrow.right") { editing = true }
                NavigationLink { LabelPreviewView(box: box) } label: {
                    Label("Anteprima etichetta", systemImage: "qrcode")
                }
                if box.items.isEmpty && box.children.isEmpty {
                    Button("Elimina luogo", systemImage: "trash", role: .destructive) {
                        dismiss()
                        context.delete(box)
                    }
                }
            }
        }
        .navigationTitle(box.name)
        .sheet(isPresented: $adding) { BatchAddView(initialBox: box) }
        .sheet(isPresented: $addingPlace) { BoxFormView(initialParent: box) }
        .sheet(isPresented: $editing) { BoxFormView(box: box) }
    }
}
