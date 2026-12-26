const draft = document.querySelector('#draft');
const viewer = document.querySelector('#viewer');
viewer.onclick = () => viewer.close();
let database;
function access(mode, action) {
    database ??= new Promise((resolve, reject) => {
        const request = indexedDB.open('smart-todo-images', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('files');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
    return database.then(db => new Promise((resolve, reject) => {
        const tx = db.transaction('files', mode);
        const result = action(tx.objectStore('files'));
        tx.oncomplete = () => resolve(result?.result);
        tx.onabort = () => reject(tx.error);
    }));
}

export function discard(images) {
    if (images?.length) access('readwrite', store => images.forEach(i => store.delete(i.key))).catch(console.error);
}

export function compose(form, input, save) {
    const files = document.querySelector('#files');
    const pending = new Map();
    let busy = false;
    function attach(items) {
        if (busy) return;
        for (const file of items) {
            if (!file.type.startsWith('image/')) continue;
            const row = document.createElement('div');
            row.innerHTML = '<img alt="Önizleme"><input maxlength="80" placeholder="Görsel etiketi" aria-label="Görsel etiketi"><button aria-label="Görseli kaldır">×</button>';
            const url = URL.createObjectURL(file);
            row.firstChild.src = url;
            row.lastChild.onclick = () => {
                if (busy) return;
                URL.revokeObjectURL(url);
                pending.delete(row);
                row.remove();
            };
            pending.set(row, {key: crypto.randomUUID(), file});
            draft.append(row);
        }
        input.focus();
    }
    document.querySelector('#attach').onclick = () => files.click();
    files.onchange = () => { attach([...files.files]); files.value = ''; };
    input.onpaste = e => {
        const images = [...e.clipboardData.files].filter(f => f.type.startsWith('image/'));
        if (images.length) {
            e.preventDefault();
            attach(images);
        }
    };
    form.onsubmit = async e => {
        e.preventDefault();
        const text = input.value.trim();
        if (busy || (!text && !pending.size)) return;
        busy = input.readOnly = true;
        const images = [...pending].map(([row, {key}]) => ({
            key, tag: row.querySelector('input').value.trim()
        }));
        try {
            if (images.length) await access('readwrite', store =>
                pending.forEach(({file,key}) => store.put(file,key)));
            save(text, images);
        } catch (error) {
            console.error(error);
            discard(images);
            alert('Kaydedilemedi. Tarayıcı depolama alanını kontrol edin.');
            return;
        } finally {
            busy = input.readOnly = false;
        }
        for (const row of pending.keys()) row.lastChild.click();
        input.focus();
    };
}

let urls = [];
export function gallery(list, todos) {
    urls.forEach(url => URL.revokeObjectURL(url));
    urls = [];
    todos.forEach(({images}, index) => {
        if (!images?.length) return;
        const group = document.createElement('div');
        group.className = 'gallery';
        list.children[index].append(group);
        images.forEach(({key, tag}) => {
            const button = document.createElement('button');
            group.append(button);
            button.textContent = tag || 'Görsel';
            access('readonly', store => store.get(key)).then(file => {
                if (!button.isConnected) return;
                const image = new Image();
                image.alt = tag || 'Görsel';
                image.src = URL.createObjectURL(file);
                urls.push(image.src);
                button.prepend(image);
                button.onclick = () => {
                    viewer.querySelector('img').src = image.src;
                    viewer.querySelector('p').textContent = tag;
                    viewer.showModal();
                };
            }).catch(() => button.textContent = 'Görsel açılamadı');
        });
    });
}
