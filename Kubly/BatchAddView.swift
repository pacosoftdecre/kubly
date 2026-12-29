import SwiftUI
import SwiftData
import PhotosUI

/// Inserimento di più oggetti in tre passi: oggetti, posto, riepilogo.
struct BatchAddView: View {
    var initialBox: Box? = nil

    struct Draft: Identifiable {
        let id = UUID()
        var name = ""
        var original: UIImage?
        var lifted: UIImage?
        var useOriginal = false
        var working = false
        var quantity = 1
        var category = "Altro"
        var tags = ""
        var details = ""
        var favorite = false
        var ownPlace = false
        var box: Box?
        var merge = false

        var shown: UIImage? { useOriginal ? original : (lifted ?? original) }
    }

    @Environment(\.modelContext) private var context
    @Environment(\.dismiss) private var dismiss
    @Query(sort: \Box.name) private var boxes: [Box]
    @Query private var items: [Item]
    @State private var step = 1
    @State private var drafts: [Draft] = []
    @State private var box: Box?
    @State private var camera = false
    @State private var creating = false
    @State private var picked: [PhotosPickerItem] = []
    @State private var loaded = false

    private var named: Bool {
        !drafts.isEmpty && drafts.allSatisfy { !$0.name.trimmingCharacters(in: .whitespaces).isEmpty }
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    ProgressView(value: Double(step), total: 3) { Text("Passo \(step) di 3") }
                }
                switch step {
                case 1: itemsStep
                case 2: placeStep
                default: reviewStep
                }
            }
            .navigationTitle(step == 1 ? "Prepara gli oggetti" : step == 2 ? "Dove vanno?" : "Controlla e salva")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(step == 1 ? "Annulla" : "Indietro") {
                        if step == 1 { dismiss() } else { step -= 1 }
                    }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(step == 3 ? "Salva tutto" : "Avanti") {
                        if step == 3 { save() } else { step += 1 }
                    }
                    .disabled(!named || (step == 3 && drafts.contains { $0.working }))
                }
            }
            .fullScreenCover(isPresented: $camera) {
                CameraPicker { add($0) }.ignoresSafeArea()
            }
            .sheet(isPresented: $creating) { BoxFormView(initialParent: box) }
            .onChange(of: picked) { _, values in
                guard !values.isEmpty else { return }
                picked = []
                Task {
                    for value in values {
                        if let data = try? await value.loadTransferable(type: Data.self),
                           let image = UIImage(data: data) { add(image) }
                    }
                }
            }
            .onAppear {
                guard !loaded else { return }
                loaded = true
                box = initialBox
            }
        }
        // Uno scorrimento per sbaglio non deve buttare via il lavoro.
        .interactiveDismissDisabled(!drafts.isEmpty)
    }

    @ViewBuilder private var itemsStep: some View {
        Section {
            if UIImagePickerController.isSourceTypeAvailable(.camera) {
                Button("Scatta foto", systemImage: "camera") { camera = true }
            }
            PhotosPicker(selection: $picked, maxSelectionCount: 20, matching: .images) {
                Label("Dalla libreria", systemImage: "photo.on.rectangle")
            }
            Button("Solo il nome", systemImage: "plus") { drafts.append(Draft()) }
        }
        Section("\(drafts.count) da salvare") {
            ForEach($drafts) { $draft in
                HStack(spacing: 12) {
                    preview(draft, side: 56)
                    TextField("Nome oggetto", text: $draft.name)
                }
            }
            .onDelete { drafts.remove(atOffsets: $0) }
        }
    }

    @ViewBuilder private var placeStep: some View {
        Section {
            Picker("Un posto per tutti", selection: $box) {
                Text("Senza posto").tag(nil as Box?)
                ForEach(boxes) { b in Text(b.place).tag(b as Box?) }
            }
            .pickerStyle(.navigationLink)
            Button("Crea un luogo nuovo", systemImage: "plus") { creating = true }
        } footer: {
            Text("Nel riepilogo puoi cambiarlo per un solo oggetto.")
        }
    }

    @ViewBuilder private var reviewStep: some View {
        ForEach($drafts) { $draft in
            Section {
                preview(draft, side: 160)
                if draft.working { ProgressView("Estraggo l'oggetto…") }
                if draft.lifted != nil { Toggle("Usa foto originale", isOn: $draft.useOriginal) }
                TextField("Nome oggetto", text: $draft.name)
                if let twin = twin(of: draft.name) {
                    Toggle("«\(twin.name)» esiste già: somma la quantità", isOn: $draft.merge)
                }
                Toggle("Posto diverso dagli altri", isOn: $draft.ownPlace)
                if draft.ownPlace {
                    Picker("Posto", selection: $draft.box) {
                        Text("Senza posto").tag(nil as Box?)
                        ForEach(boxes) { b in Text(b.place).tag(b as Box?) }
                    }
                    .pickerStyle(.navigationLink)
                }
                Stepper("Quantità: \(draft.quantity)", value: $draft.quantity, in: 1...999)
                Picker("Categoria", selection: $draft.category) {
                    ForEach(Item.categories, id: \.self) { Text($0) }
                }
                TextField("Etichette, separate da virgola", text: $draft.tags)
                TextField("Descrizione", text: $draft.details, axis: .vertical)
                Toggle("Preferito", isOn: $draft.favorite)
            }
        }
    }

    @ViewBuilder private func preview(_ draft: Draft, side: CGFloat) -> some View {
        if let image = draft.shown {
            Image(uiImage: image).resizable().scaledToFit().frame(maxWidth: side, maxHeight: side)
        }
    }

    private func twin(of name: String) -> Item? {
        let key = name.trimmingCharacters(in: .whitespaces)
        return items.first {
            !$0.secret && $0.name.compare(key, options: [.caseInsensitive, .diacriticInsensitive]) == .orderedSame
        }
    }

    private func add(_ image: UIImage) {
        let photo = image.resized()
        let draft = Draft(original: photo, working: true)
        drafts.append(draft)
        Task {
            let result = await Task.detached { liftSubject(photo) }.value
            if let i = drafts.firstIndex(where: { $0.id == draft.id }) {
                drafts[i].lifted = result
                drafts[i].working = false
            }
        }
    }

    private func save() {
        for draft in drafts {
            if draft.merge, let twin = twin(of: draft.name) {
                twin.quantity += draft.quantity
                continue
            }
            let new = Item(name: draft.name.trimmingCharacters(in: .whitespaces), details: draft.details,
                           category: draft.category, quantity: draft.quantity, secret: false,
                           photo: draft.shown?.jpegData(compressionQuality: 0.85))
            context.insert(new)
            new.box = draft.ownPlace ? draft.box : box
            new.tags = Item.tags(from: draft.tags)
            new.favorite = draft.favorite
        }
        dismiss()
    }
}
